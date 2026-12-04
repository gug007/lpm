package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsProperties.StateDescription
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.click
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasNoClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationDensity
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.LocalConversationDensity
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The compact chat (… › View › Layout): plain step lines, each thought on its step's line. */
@RunWith(RobolectricTestRunner::class)
class ConversationCompactUiTest {
    @get:Rule
    val compose = createComposeRule()

    private var density by mutableStateOf(ConversationDensity.Compact)

    private fun show(vararg items: ConversationItem) = compose.setContent {
        LpmTheme(darkTheme = true) {
            CompositionLocalProvider(LocalConversationDensity provides density) {
                ConversationScreen(
                    state = ConversationUiState(
                        items = items.toList(),
                        rows = ConversationRow.rows(items.toList(), live = false),
                        loaded = true
                    ),
                    background = Color.Black,
                    actions = ConversationActions()
                )
            }
        }
    }

    private fun tool(
        id: String,
        what: String,
        verb: String,
        subject: String = "",
        thinking: String = ""
    ) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                what,
                verb,
                subject,
                true,
                "",
                null,
                null,
                "",
                ConversationTool.State.Done,
                thinking = thinking
            )
        )
    )

    private val expanded = SemanticsMatcher.expectValue(StateDescription, "Expanded")
    private val collapsed = SemanticsMatcher.expectValue(StateDescription, "Collapsed")

    @Test
    fun `a thought with words keeps its own line, its first sentence beside its time`() {
        show(
            tool("t", "think", "Thought for 24s", thinking = "Checking the tests first."),
            tool("r", "run", "Ran", "npm test")
        )
        compose.onNodeWithContentDescription("Show thinking, Thought for 24s").assertDoesNotExist()
        compose.onNodeWithText("Checking the tests first.").assertDoesNotExist()
        compose.onNodeWithContentDescription("Thought for 24s, Checking the tests first")
            .assert(collapsed)
            .performClick()
        compose.onNodeWithText("Checking the tests first.").assertExists()
        compose.onNodeWithContentDescription("Thought for 24s, Checking the tests first")
            .assert(expanded)
        compose.onNodeWithContentDescription("Done, Ran npm test").assert(collapsed)
    }

    @Test
    fun `a thought with no words reads its verb and doesn't open`() {
        show(tool("r", "run", "Ran", "npm test"), tool("t", "think", "Thought for 24s"))
        compose.onNodeWithContentDescription("Thought for 24s")
            .assert(SemanticsMatcher.keyNotDefined(StateDescription))
            .assert(hasNoClickAction())
    }

    @Test
    fun `a thought with no step to join keeps its own line`() {
        show(tool("t", "think", "Thought for 24s", thinking = "Checking."))
        compose.onNodeWithContentDescription("Show thinking, Thought for 24s").assertDoesNotExist()
        compose.onNodeWithContentDescription("Thought for 24s, Checking")
            .assert(collapsed)
            .performClick()
        compose.onNodeWithText("Checking.").assertExists()
    }

    @Test
    fun `the comfortable chat keeps thoughts on lines of their own`() {
        density = ConversationDensity.Comfortable
        show(
            tool("t", "think", "Thought for 24s", thinking = "Checking the tests first."),
            tool("r", "run", "Ran", "npm test")
        )
        compose.onNodeWithContentDescription("Show thinking, Thought for 24s").assertDoesNotExist()
        compose.onNodeWithContentDescription("Thought for 24s, Checking the tests first")
            .assert(collapsed)
    }

    @Test
    fun `steps keep close to the words that called them`() {
        show(
            ConversationItem("w", Kind.Text("Checking the build.")),
            tool("r", "run", "Ran", "npm test")
        )
        fun gap(): Float {
            compose.waitForIdle()
            val words = compose.onNodeWithText("Checking the build.").getUnclippedBoundsInRoot()
            val line = compose.onNodeWithContentDescription(
                "Done, Ran npm test"
            ).getUnclippedBoundsInRoot()
            return (line.top - words.bottom).value
        }
        val compact = gap()
        density = ConversationDensity.Comfortable
        // The list's gap less 2 dp, and the line's 7 dp of room less 3.
        assertEquals((14.dp - 2.dp + 7.dp - 3.dp).value, gap() - compact, 0.5f)
    }

    @Test
    fun `a step drawn up into the list's gap still opens from its top`() {
        show(
            ConversationItem("w", Kind.Text("Checking the build.")),
            tool("r", "run", "Ran", "npm test")
        )
        compose.onNodeWithContentDescription("Done, Ran npm test")
            .performTouchInput { click(Offset(centerX, 1f)) }
        compose.onNodeWithContentDescription("Done, Ran npm test").assert(expanded)
    }
}
