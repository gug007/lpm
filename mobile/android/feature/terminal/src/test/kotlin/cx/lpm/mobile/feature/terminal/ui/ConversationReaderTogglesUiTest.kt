package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationTool.State
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationReveal
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.LocalConversationView
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowSystemClock

/** What the reader opens and closes in the chat stays where they tapped it. */
@RunWith(RobolectricTestRunner::class)
class ConversationReaderTogglesUiTest {
    @get:Rule
    val compose = createComposeRule()

    private var state by mutableStateOf(ConversationUiState())
    private val details = mutableStateMapOf<String, ConversationDetail>()

    private fun state(items: List<ConversationItem>, live: Boolean = false) = ConversationUiState(
        items = items,
        rows = ConversationRow.rows(items, live = live),
        loaded = true,
        paced = live
    )

    private fun ran(id: String, state: State = State.Done, tail: List<String>? = null) =
        ConversationItem(
            id,
            Kind.Tool(
                ConversationTool("run", "Ran", id, true, "", null, null, "", state, tail = tail)
            )
        )

    /** A turn that ran 10 + [n] commands, saying something before each. */
    private fun turn(n: Int) = listOf(ConversationItem("p$n", Kind.Prompt("Question $n", 0))) +
        (1..10 + n).flatMap {
            listOf(ConversationItem("s$n-$it", Kind.Text("Now $n-$it.")), ran("c$n-$it"))
        } + ConversationItem("a$n", Kind.Text("Answer $n"))

    private fun show(
        items: List<ConversationItem>,
        view: ConversationViewMode = ConversationViewMode.Normal,
        reveal: ConversationReveal? = null
    ) {
        state = state(items)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalConversationView provides view) {
                    Box(Modifier.height(440.dp)) {
                        ConversationScreen(
                            state,
                            Color.Black,
                            ConversationActions(detail = { details[it.id] }),
                            reveal = reveal
                        )
                    }
                }
            }
        }
        compose.waitForIdle()
    }

    private fun said(text: String) = compose.onNodeWithContentDescription(text, substring = true)
    private fun words(text: String) = compose.onNodeWithText(text, substring = true)
    private fun jump() = said("Scroll to Latest")
    private fun list() = compose.onNode(hasScrollToIndexAction())
    private fun SemanticsNodeInteraction.top() = getUnclippedBoundsInRoot().top.value

    /** [change] leaves this where it is, in every frame it takes. */
    private fun SemanticsNodeInteraction.stays(change: SemanticsNodeInteraction.() -> Unit) {
        compose.waitForIdle()
        val at = top()
        compose.mainClock.autoAdvance = false
        change()
        repeat(12) {
            compose.mainClock.advanceTimeByFrame()
            assertEquals(at, top(), 0.5f)
        }
        compose.mainClock.autoAdvance = true
        compose.waitForIdle()
        assertEquals(at, top(), 0.5f)
    }

    @Test
    fun `a turn's work opens and closes under its line`() {
        show(turn(1) + turn(2))
        val line = said("ran 12")
        line.stays { performClick() }
        words("Now 2-1.").assertIsDisplayed()
        jump().assertExists()

        line.stays { performClick() }
        words("Now 2-1.").assertDoesNotExist()
        words("Answer 2").assertIsDisplayed()
        jump().assertDoesNotExist()

        state = state(turn(1) + turn(2) + ConversationItem("p3", Kind.Prompt("And now?", 0)))
        words("And now?").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    @Test
    fun `it does where the steps are rows of their own too`() {
        show((1..4).flatMap(::turn), ConversationViewMode.Detailed)
        list().performScrollToNode(hasContentDescription("ran 12", substring = true))
        val up = said("ran 12")
        up.stays { performClick() }
        words("Now 2-1.").assertDoesNotExist()
        up.stays { performClick() }
        words("Now 2-1.").assertExists()

        list().performScrollToNode(hasContentDescription("ran 14", substring = true))
        val last = said("ran 14")
        last.performClick()
        words("Answer 4").assertIsDisplayed()
        jump().assertDoesNotExist()
        last.stays { performClick() }
        words("Now 4-1.").assertIsDisplayed()
        jump().assertExists()
        last.stays { performClick() }
        words("Answer 4").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    @Test
    fun `work gone to in the focus view closes with the reader left there`() {
        show(
            (1..6).flatMap(::turn),
            ConversationViewMode.Focus,
            reveal = ConversationReveal("s4-1")
        )
        val line = said("ran 14")
        val at = line.top()
        val asked = words("Question 4")
        asked.stays { line.performClick() }
        line.assertDoesNotExist()
        assertEquals(at, words("Answer 4").top(), 20f)
        jump().assertExists()
    }

    @Test
    fun `it does for TalkBack as well`() {
        show((1..2).flatMap(::turn), ConversationViewMode.Detailed)
        list().performScrollToNode(hasContentDescription("ran 12", substring = true))
        val line = said("ran 12")
        line.performClick()
        repeat(2) { line.stays { performSemanticsAction(SemanticsActions.OnClick) } }
        jump().assertDoesNotExist()
    }

    @Test
    fun `a step stays as what it opens to is asked for and comes in`() {
        show(
            (1..4).flatMap(::turn) + ConversationItem("p5", Kind.Prompt("Run it", 0)) + ran("build")
        )
        val line = said("Ran build")
        val end = line.top()
        details["build"] = ConversationDetail.Loading
        line.performClick()
        compose.waitForIdle()
        assertTrue(line.top() < end)
        jump().assertDoesNotExist()

        ShadowSystemClock.advanceBy(Duration.ofSeconds(4))
        line.stays { details["build"] = output(20) }
        jump().assertExists()

        line.performClick()
        compose.waitForIdle()
        assertEquals(end, line.top(), 0.5f)
        jump().assertDoesNotExist()
    }

    @Test
    fun `two steps opened one after the other stay as each comes in`() {
        val steps = listOf(ran("lint"), edited("notes"))
        val items =
            (1..4).flatMap(::turn) + ConversationItem("p5", Kind.Prompt("Run it", 0)) + steps
        show(items)
        state = state(items, live = true)
        details["lint"] = ConversationDetail.Loading
        details["notes"] = ConversationDetail.Loading
        val lines = listOf("Ran lint", "Edited notes").map(::said)
        lines.forEach { it.performClick() }
        lines[0].stays { details["lint"] = output(20) }
        jump().assertExists()
        lines[0].stays { details["notes"] = output(20) }
    }

    private fun output(parts: Int) = ConversationDetail.Parts(
        (1..parts).map {
            ConversationPart("Output $it", ConversationPart.Style.Code, "one\ntwo\nthree")
        }
    )

    @Test
    fun `reading up in the running turn doesn't creep as its commands end`() {
        val steps = (1..30).flatMap { listOf(ran("c$it"), edited("e$it")) }
        fun running(tail: List<String>?, vararg done: ConversationItem) = state(
            listOf(ConversationItem("p", Kind.Prompt("Go", 0))) + steps + done +
                ran("last", State.Running, tail),
            live = true
        )
        show(emptyList())
        state = running(listOf("a", "b", "c", "d"))
        compose.waitForIdle()
        list().performTouchInput {
            down(center)
            repeat(6) { moveBy(Offset(0f, 100f)) }
            up()
        }
        compose.waitForIdle()
        jump().assertExists()
        val line = (1..30).map { said("Edited e$it,") }.first {
            runCatching { it.assertIsDisplayed() }.isSuccess
        }
        line.stays { state = running(null) }
        line.stays { state = running(listOf("a")) }
        line.stays { state = running(listOf("a", "b", "c", "d"), ran("more"), edited("again")) }
        line.stays { state = running(null) }
        jump().assertExists()
    }

    private fun edited(id: String) = ConversationItem(
        id,
        Kind.Tool(ConversationTool("edit", "Edited", id, true, id, 1, 1, "", State.Done))
    )

    @Test
    fun `the rest of a long prompt shows from where its button was`() {
        val lines = (1..80).joinToString("\n") { "Line $it" }
        show(turn(1) + ConversationItem("p2", Kind.Prompt(lines, 0)))
        words("Line 1\n").stays { words("More Lines").performClick() }
        jump().assertExists()

        toEnd()
        words("Show Less").let {
            val at = it.top()
            it.performClick()
            assertEquals(at, words("More Lines").top(), 0.5f)
        }
    }

    @Test
    fun `a long code block does as well, with words under it`() {
        val code = (1..80).joinToString("\n") { "line $it;" }
        val answer = ConversationItem("a", Kind.Text("Here:\n\n```\n$code\n```\n\nThat's all."))
        show(turn(1) + ConversationItem("p2", Kind.Prompt("Show me", 0)) + answer)
        words("Here:").stays { words("Show All 80 Lines").performClick() }
        jump().assertExists()

        toEnd()
        words("Show Less").let {
            val at = it.top()
            it.performClick()
            assertEquals(at, words("Show All 80 Lines").top(), 0.5f)
        }
        words("That's all.").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    private fun toEnd() {
        list().performTouchInput {
            down(center)
            repeat(20) { moveBy(Offset(0f, -200f)) }
            up()
        }
        jump().assertDoesNotExist()
    }

    @Test
    fun `a finished plan opens under its heading`() {
        show(turn(1))
        val todos = (1..30).map { ConversationTodo("Step $it", ConversationTodo.State.Done) }
        state = state.copy(plan = todos)
        val heading = said("30 of 30 done")
        repeat(2) { heading.stays { performClick() } }
        jump().assertDoesNotExist()
    }

    @Test
    fun `new output is still followed after a small step was opened`() {
        val start = turn(1) + ConversationItem("p2", Kind.Prompt("Run it", 0)) + ran("build")
        show(start)
        state = state(start, live = true)
        details["build"] = output(1)
        val line = said("Ran build")
        val at = line.top()
        line.performClick()
        compose.waitForIdle()
        assertNotEquals(at, line.top())
        for (n in 1..12) {
            val more = (1..n).flatMap { listOf(edited("e$it"), ran("r$it")) }
            state = state(start + more, live = true)
            said("Ran r$n").assertIsDisplayed()
        }
        jump().assertDoesNotExist()
    }
}
