package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.core.model.ConversationViewMode.Detailed
import cx.lpm.mobile.core.model.ConversationViewMode.Focus
import cx.lpm.mobile.core.model.ConversationViewMode.Normal
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationReveal
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.LocalConversationView
import kotlin.math.abs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** How much of the agent's work the chat shows in each view. */
@RunWith(RobolectricTestRunner::class)
class ConversationViewUiTest {
    @get:Rule
    val compose = createComposeRule()

    private var mode by mutableStateOf(Normal)
    private var reveal by mutableStateOf<ConversationReveal?>(null)
    private val loaded = mutableListOf<String>()

    private fun tool(id: String, what: String, verb: String, path: String = "") = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                what,
                verb,
                id,
                true,
                path,
                null,
                null,
                "",
                ConversationTool.State.Done
            )
        )
    )

    private fun turn(n: Int) = listOf(
        ConversationItem("p$n", Kind.Prompt("Question $n", 0)),
        ConversationItem("e$n", Kind.Text("Looking at $n")),
        tool("r$n", "read", "Read"),
        tool("x$n", "run", "Ran"),
        ConversationItem("a$n", Kind.Text("Answer $n"))
    )

    private fun show(items: List<ConversationItem>, pins: List<ConversationPin> = emptyList()) {
        val rows = ConversationRow.rows(items)
        val state = ConversationUiState(
            items = items,
            rows = rows,
            loaded = true,
            pins = pins,
            placed = PlacedPin.place(pins, rows, more = false)
        )
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalConversationView provides mode) {
                    ConversationScreen(
                        state = state,
                        background = Color.Black,
                        actions = ConversationActions(onLoadDetail = { loaded += it.id }),
                        reveal = reveal
                    )
                }
            }
        }
    }

    private fun pick(view: ConversationViewMode) {
        mode = view
        compose.waitForIdle()
    }

    private fun words(text: String) = compose.onNodeWithText(text, substring = true)
    private fun said(text: String) = compose.onNodeWithContentDescription(text, substring = true)

    @Test
    fun `each view shows as much of the work as it says`() {
        show(turn(1))
        said("read 1").assertIsDisplayed()
        words("Looking at 1").assertDoesNotExist()

        pick(Detailed)
        said("read 1").assertIsDisplayed()
        words("Looking at 1").assertIsDisplayed()
        said("Read r1").assertIsDisplayed()
        said("Ran x1").assertIsDisplayed()

        pick(Focus)
        said("read 1").assertDoesNotExist()
        said("Read r1").assertDoesNotExist()
        words("Question 1").assertIsDisplayed()
        words("Answer 1").assertIsDisplayed()
    }

    @Test
    fun `work shut in the detailed view is one line until the view changes`() {
        show(turn(1))
        pick(Detailed)
        said("read 1").performClick()
        words("Looking at 1").assertDoesNotExist()
        said("read 1").performClick()
        words("Looking at 1").assertIsDisplayed()
        said("read 1").performClick()
        pick(Normal)
        words("Looking at 1").assertDoesNotExist()
        pick(Detailed)
        words("Looking at 1").assertIsDisplayed()
    }

    @Test
    fun `an edit opens by itself in the detailed view`() {
        show(
            listOf(
                ConversationItem("p", Kind.Prompt("Fix it", 0)),
                tool("e", "edit", "Edited", "a.ts"),
                tool("r", "read", "Read"),
                ConversationItem("a", Kind.Text("Fixed"))
            )
        )
        assertEquals(emptyList<String>(), loaded)
        pick(Detailed)
        compose.mainClock.advanceTimeBy(200)
        compose.waitForIdle()
        assertEquals(listOf("e"), loaded)
        said("Edited e").performClick()
        pick(Normal)
        pick(Detailed)
        compose.mainClock.advanceTimeBy(200)
        compose.waitForIdle()
        assertEquals(listOf("e", "e"), loaded)
    }

    private fun top(text: String): Dp = words(text).getUnclippedBoundsInRoot().top

    private fun assertNear(expected: Dp, actual: Dp) =
        assertTrue("$actual is not at $expected", abs((expected - actual).value) < 2f)

    @Test
    fun `the reader stays where they were in each view`() {
        show((0 until 40).flatMap(::turn))
        reveal = ConversationReveal("p20")
        compose.waitForIdle()
        val at = top("Question 20")
        assertTrue("$at is under the pinned prompt", at > 34.dp)
        listOf(Detailed, Normal, Focus, Detailed, Focus, Normal).forEach { view ->
            pick(view)
            assertNear(at, top("Question 20"))
        }
    }

    @Test
    fun `a chat at its end stays there in each view`() {
        show((0 until 40).flatMap(::turn))
        val at = top("Answer 39")
        listOf(Detailed, Focus, Normal).forEach { view ->
            pick(view)
            assertNear(at, top("Answer 39"))
        }
    }

    @Test
    fun `the start of the chat stays there in each view`() {
        show((0 until 40).flatMap(::turn))
        reveal = ConversationReveal("p0")
        compose.waitForIdle()
        val at = top("Question 0")
        listOf(Detailed, Focus, Normal).forEach { view ->
            pick(view)
            assertNear(at, top("Question 0"))
        }
    }

    @Test
    fun `a pin in work the focus view leaves out is opened to`() {
        mode = Focus
        show((0 until 40).flatMap(::turn), listOf(ConversationPin("e10", label = "Pinned words")))
        compose.onNodeWithText("1 pin").performClick()
        compose.onNodeWithText("Pinned words").performClick()
        compose.waitForIdle()
        words("Looking at 10").assertIsDisplayed()
    }

    @Test
    fun `a pin in work comes to the top in the detailed view`() {
        mode = Detailed
        show((0 until 40).flatMap(::turn), listOf(ConversationPin("e10", label = "Pinned words")))
        compose.onNodeWithText("1 pin").performClick()
        compose.onNodeWithText("Pinned words").performClick()
        compose.waitForIdle()
        words("Looking at 10").assertIsDisplayed()
    }

    @Test
    fun `a message quoted from work the focus view leaves out is opened to`() {
        mode = Focus
        show((0 until 40).flatMap(::turn))
        reveal = ConversationReveal("e10")
        compose.waitForIdle()
        words("Looking at 10").assertIsDisplayed()
    }

    @Test
    fun `a message quoted from work that's folded is opened to`() {
        show((0 until 40).flatMap(::turn))
        reveal = ConversationReveal("e10")
        compose.waitForIdle()
        words("Looking at 10").assertIsDisplayed()
    }

    @Test
    fun `a message quoted from work shut in the detailed view is opened to`() {
        mode = ConversationViewMode.Detailed
        show(turn(1))
        said("read 1").performClick()
        words("Looking at 1").assertDoesNotExist()
        reveal = ConversationReveal("e1")
        compose.waitForIdle()
        words("Looking at 1").assertIsDisplayed()
    }

    @Test
    fun `a scrolled chat keeps its place with a step at the top`() {
        mode = Detailed
        show((0 until 40).flatMap(::turn))
        compose.onNode(hasScrollToIndexAction()).performTouchInput { swipeDown() }
        reveal = ConversationReveal("x20")
        compose.waitForIdle()
        pick(Normal)
        words("Answer 20").assertIsDisplayed()
    }
}
