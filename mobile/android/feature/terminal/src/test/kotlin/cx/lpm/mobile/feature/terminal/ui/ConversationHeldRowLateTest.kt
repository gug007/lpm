package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What grows in a chat right after the reader opened or closed something in it. */
@RunWith(RobolectricTestRunner::class)
class ConversationHeldRowLateTest {
    @get:Rule
    val compose = createComposeRule()

    private val chat = HeldChat()

    private fun show(setUp: HeldChat.() -> Unit) {
        chat.setUp()
        compose.setContent { chat.Content() }
        compose.waitForIdle()
    }

    private fun tap(row: Int) {
        compose.onNodeWithTag("line $row").performClick()
        compose.waitForIdle()
    }

    private fun top(row: Int): Int {
        compose.waitForIdle()
        return compose.onNodeWithTag("line $row").getUnclippedBoundsInRoot().top.value.toInt()
    }

    private val isAtEnd: Boolean
        get() = compose.runOnIdle {
            chat.follow.atEnd &&
                chat.list.firstVisibleItemIndex + chat.list.firstVisibleItemScrollOffset == 0
        }

    @Test
    fun `new output is followed right after something was closed`() {
        show { row(1).opensTo = 2_000.dp }
        val end = top(0)
        repeat(2) { tap(1) }
        chat.row(0).under = 600.dp
        assertEquals(end - 600, top(0))
        assertTrue(isAtEnd)
    }

    @Test
    fun `so is what was closed when it grows`() {
        show { row(1).opensTo = 150.dp }
        val at = top(1)
        repeat(2) { tap(1) }
        chat.row(1).under = 600.dp
        assertEquals(at - 600, top(1))
        assertTrue(isAtEnd)
    }

    @Test
    fun `one opened before another stays as its words come in`() {
        show { for (row in 1..2) row(row).opensTo = 40.dp }
        tap(2)
        tap(1)
        val at = top(2)
        chat.row(2).under = 2_000.dp
        chat.row(2).isHere = true
        assertEquals(at, top(2))
        assertFalse(isAtEnd)
    }

    @Test
    fun `it leaves another opened over it`() {
        show { for (row in 1..2) row(row).opensTo = 40.dp }
        tap(1)
        tap(2)
        val at = top(2) to top(1)
        chat.row(1).under = 2_000.dp
        chat.row(1).isHere = true
        assertEquals(at, top(2) to top(1))
        assertFalse(isAtEnd)
    }

    @Test
    fun `new output is followed after two were opened`() {
        show { for (row in 1..2) row(row).opensTo = 40.dp }
        val end = top(0)
        tap(1)
        tap(2)
        chat.row(0).under = 600.dp
        assertEquals(end - 600, top(0))
        assertTrue(isAtEnd)
    }
}
