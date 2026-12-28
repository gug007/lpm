package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.feature.terminal.ui.HeldChat.Row
import java.time.Duration
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowSystemClock

/** What the reader looks at stays in place as rows around it grow, shrink, come and go. */
@RunWith(RobolectricTestRunner::class)
class ConversationHeldRowTest {
    @get:Rule
    val compose = createComposeRule()

    private var chat = HeldChat()

    private fun show(shown: HeldChat = chat, setUp: HeldChat.() -> Unit = {}) {
        chat = shown.apply(setUp)
        compose.setContent { chat.Content() }
        compose.waitForIdle()
    }

    private fun line(row: Int) = compose.onNodeWithTag("line $row")
    private fun top(tag: String) =
        compose.onNodeWithTag(tag).getUnclippedBoundsInRoot().top.value.toInt()
    private fun top(row: Int) = top("line $row")

    /** Where the line of [row] was drawn in each frame [change] took, one after the other. */
    private fun frames(row: Int, change: () -> Unit): Set<Int> {
        compose.waitForIdle()
        chat.placed.clear()
        compose.mainClock.autoAdvance = false
        change()
        val seen = mutableSetOf<Int>()
        repeat(8) {
            compose.mainClock.advanceTimeByFrame()
            seen += top(row)
        }
        compose.mainClock.autoAdvance = true
        compose.waitForIdle()
        return seen + top(row) + chat.placed["$row"].orEmpty()
    }

    private fun scrollTo(index: Int, offset: Int) = compose.runOnIdle {
        runBlocking { chat.list.scrollToItem(index, offset) }
        chat.follow.scrolled()
    }

    private val isAtEnd: Boolean
        get() = compose.runOnIdle {
            chat.follow.atEnd &&
                chat.list.firstVisibleItemIndex + chat.list.firstVisibleItemScrollOffset == 0
        }

    @Test
    fun `what opens to more than fits stays where it was tapped, and so when it closes`() {
        show { row(1).opensTo = 2_000.dp }
        val at = top(1)
        assertEquals(setOf(at), frames(1) { line(1).performClick() })
        assertFalse(isAtEnd)
        assertEquals(setOf(at), frames(1) { line(1).performClick() })
        assertEquals(at - 100, top(2))
        assertEquals(at + 100, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `what opens and closes away from the end stays there too`() {
        show { row(4).opensTo = 2_000.dp }
        scrollTo(4, 30)
        val at = top(4)
        repeat(4) { assertEquals(setOf(at), frames(4) { line(4).performClick() }) }
        assertEquals(at - 100, top(5))
        assertEquals(at + 100, top(3))
        assertFalse(isAtEnd)
    }

    @Test
    fun `the oldest row stays where it was tapped`() {
        show { row(9).opensTo = 2_000.dp }
        scrollTo(10, 0)
        val at = top(9)
        repeat(2) { assertEquals(setOf(at), frames(9) { line(9).performClick() }) }
    }

    @Test
    fun `so does the oldest whose rows go in under it`() {
        show(HeldChat(rows = 3)) { row(2).opensRows = (100..140).map { Row("$it") } }
        val at = top(2)
        repeat(2) { assertEquals(setOf(at), frames(2) { line(2).performClick() }) }
        assertTrue(isAtEnd)
    }

    @Test
    fun `the end stays in view as long as what was tapped does too`() {
        show { row(1).opensTo = 150.dp }
        val at = top(1)
        assertEquals(setOf(at - 150), frames(1) { line(1).performClick() } - at)
        assertEquals(at + 100, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `it stays when it would go under the bar`() {
        show(HeldChat(above = 60.dp)) { row(1).opensTo = 150.dp }
        val at = top(1)
        assertEquals(setOf(at), frames(1) { line(1).performClick() })
    }

    @Test
    fun `what comes in once it's read follows from where the line is by then`() {
        show { row(1).opensTo = 40.dp }
        val at = top(1)
        line(1).performClick()
        assertEquals(at - 40, top(1))
        ShadowSystemClock.advanceBy(Duration.ofSeconds(5))
        val seen = frames(1) {
            chat.row(1).under = 2_000.dp
            chat.row(1).isHere = true
        }
        assertEquals(setOf(at - 40), seen)
        assertFalse(isAtEnd)
    }

    @Test
    fun `the end is back when what it opened to turns out to fit`() {
        show { row(1).opensTo = 2_000.dp }
        val at = top(1)
        line(1).performClick()
        chat.row(1).under = 50.dp
        compose.waitForIdle()
        assertEquals(at - 50, top(1))
        assertTrue(isAtEnd)
    }

    @Test
    fun `rows of their own it puts in and takes out leave the line`() {
        show { row(1).opensRows = (100..140).map { Row("$it") } }
        val at = top(1)
        assertEquals(setOf(at), frames(1) { line(1).performClick() })
        assertEquals(at + 100, top(140))
        assertEquals(setOf(at), frames(1) { line(1).performClick() })
        assertEquals(at + 100, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `rows it put in that grow leave the line too`() {
        show { row(1).opensRows = listOf(Row("100")) }
        line(1).performClick()
        val at = top(1)
        assertEquals(setOf(at), frames(1) { chat.row(100).under = 2_000.dp })
    }

    @Test
    fun `what TalkBack or a key opens stays as well`() {
        show { row(1).opensTo = 2_000.dp }
        val at = top(1)
        val spoken = frames(1) { line(1).performSemanticsAction(SemanticsActions.OnClick) }
        assertEquals(setOf(at), spoken)
        line(1).requestFocus()
        line(1).assertIsFocused()
        assertEquals(setOf(at), frames(1) { line(1).performKeyInput { pressKey(Key.Enter) } })
        assertTrue(isAtEnd)
        assertEquals(setOf(at), frames(1) { line(1).performKeyInput { pressKey(Key.Enter) } })
        assertFalse(isAtEnd)
    }

    @Test
    fun `another finger resting on the list changes nothing`() {
        show { row(1).opensTo = 2_000.dp }
        val at = top(1)
        val seen = frames(1) {
            compose.onNodeWithTag("list").performTouchInput {
                down(0, Offset(20f, 20f))
                down(1, Offset(20f, at * density + 20f))
                up(1)
            }
        }
        assertEquals(setOf(at), seen)
    }

    @Test
    fun `the chat's own way to the end doesn't take the line along`() {
        show { row(1).opensTo = 2_000.dp }
        scrollTo(0, 35)
        var at = 0
        val seen = frames(1) {
            compose.runOnUiThread { chat.scope.launch { chat.list.animateScrollToItem(0) } }
            repeat(2) { compose.mainClock.advanceTimeByFrame() }
            at = top(1)
            assertTrue(chat.list.isScrollInProgress)
            line(1).performSemanticsAction(SemanticsActions.OnClick)
            chat.placed.clear()
        }
        // The frame that opens it still starts with a step of that way.
        assertEquals(1, seen.size)
        assertTrue(at - seen.single() in 0..20)
        assertFalse(isAtEnd)
    }

    @Test
    fun `new output keeps the end in view after a tap that opened nothing`() {
        show()
        val end = top(0)
        line(1).performClick()
        chat.row(1).under = 2_000.dp
        assertEquals(end, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `new output is followed after something opened with the end in view`() {
        show { row(2).opensTo = 50.dp }
        val end = top(0)
        line(2).performClick()
        compose.waitForIdle()
        chat.row(1).under = 2_000.dp
        assertEquals(end, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `a row opened a while ago that goes on growing is followed`() {
        show { row(1).opensTo = 50.dp }
        val end = top(0)
        line(1).performClick()
        compose.waitForIdle()
        ShadowSystemClock.advanceBy(Duration.ofSeconds(3))
        chat.row(1).under = 2_000.dp
        assertEquals(end, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `new output is followed again once what was opened is closed`() {
        show { row(1).opensTo = 2_000.dp }
        repeat(2) { line(1).performClick() }
        val end = top(0)
        chat.rows.add(0, Row("new"))
        assertEquals(end, top("line new"))
        assertTrue(isAtEnd)
    }

    @Test
    fun `new output is followed again once the reader went to the end themselves`() {
        show { row(1).opensTo = 250.dp }
        line(1).performClick()
        assertFalse(isAtEnd)
        compose.runOnUiThread { chat.scope.launch { chat.follow.toEnd() } }
        assertTrue(isAtEnd)
        val end = top(0)
        frames(0) { chat.rows.add(0, Row("new")) }
        assertEquals(end, top("line new"))
        assertTrue(isAtEnd)
    }

    @Test
    fun `closing brings the end back in a chat that fits`() {
        show(HeldChat(rows = 3)) { row(1).opensTo = 2_000.dp }
        val at = top(1)
        repeat(2) { assertEquals(setOf(at), frames(1) { line(1).performClick() }) }
        assertTrue(isAtEnd)
    }

    @Test
    fun `reading a row that goes on under the screen doesn't creep`() {
        show {
            status = 100.dp
            row(0).under = 600.dp
        }
        // Two places: with the status partly in view under the row, and with only the row.
        for ((index, offset) in listOf(1 to 60, 2 to 300)) {
            scrollTo(index, offset)
            val at = top(0)
            val seen = frames(0) {
                for (under in listOf(900, 640, 700, 580, 600)) {
                    chat.row(0).under = under.dp
                    compose.mainClock.advanceTimeByFrame()
                    assertEquals(at, top(0))
                }
            }
            assertEquals(setOf(at), seen)
        }
        assertFalse(isAtEnd)
    }

    @Test
    fun `what lands under the row being read leaves it`() {
        show { status = 100.dp }
        scrollTo(1, 60)
        val at = top(1)
        assertEquals(setOf(at), frames(1) { chat.rows.add(0, Row("new")) })
    }

    @Test
    fun `a row that grows under the finger moves with it only`() {
        show { row(0).under = 600.dp }
        scrollTo(1, 300)
        val list = compose.onNodeWithTag("list")
        list.performTouchInput {
            down(center)
            moveBy(Offset(0f, 60f))
        }
        compose.waitForIdle()
        val at = top(0)
        assertEquals(setOf(at), frames(0) { chat.row(0).under = 900.dp })
        list.performTouchInput { moveBy(Offset(0f, 50f)) }
        compose.waitForIdle()
        assertEquals(at + 50, top(0))
        list.performTouchInput { up() }
    }

    @Test
    fun `the reader's drag lets the line go`() {
        show { row(1).opensTo = 2_000.dp }
        line(1).performClick()
        compose.onNodeWithTag("list").performTouchInput {
            down(center)
            repeat(10) { moveBy(Offset(0f, -300f)) }
            up()
        }
        compose.waitForIdle()
        assertTrue(isAtEnd)
        val end = top(0)
        chat.row(1).under = 2_500.dp
        assertEquals(end, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `more of a row shows from where the button was`() {
        show {
            row(1).foot = 20.dp
            row(1).opensTo = 2_000.dp
        }
        val at = top(1)
        assertEquals(setOf(at), frames(1) { compose.onNodeWithTag("foot 1").performClick() })
    }

    @Test
    fun `less of a row leaves the button under it in place`() {
        show {
            row(1).foot = 2_000.dp
            row(1).opensTo = 2_000.dp
        }
        // At the end, and away from it.
        for (index in listOf(0, 2)) {
            chat.row(1).foot = 2_000.dp
            scrollTo(index, 0)
            val button = top("foot 1")
            compose.onNodeWithTag("foot 1").performClick()
            assertEquals(button, top("foot 1"))
            assertEquals(button - 120, top(1))
        }
    }
}
