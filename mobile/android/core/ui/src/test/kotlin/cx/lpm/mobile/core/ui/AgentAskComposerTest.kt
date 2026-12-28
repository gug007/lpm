package cx.lpm.mobile.core.ui

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A text box answered in the message box below the chat's card (the desktop's ConversationAsk). */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskComposerTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val own = AgentDialogOption("3", "Type something.", "", typed = true, input = true)
    private val question = AgentDialog(
        id = "d-1",
        question = "Which badge?",
        details = emptyList(),
        options = listOf(
            AgentDialogOption("1", "Dots", "", typed = false, selected = true),
            AgentDialogOption("2", "Steps", "", typed = false),
            own
        )
    )

    private fun ask(
        dialog: AgentDialog = question,
        composing: String? = null,
        composer: Boolean = true
    ) = AgentAsk(
        AgentDialogRead("web", "t-1", "claude_code_t-1", 42, dialog),
        input = true,
        composing = composing,
        composer = composer
    )

    private fun show(ask: AgentAsk, takes: Boolean = true) = compose.setContent {
        LpmTheme {
            AgentAskCard(
                ask = ask,
                onPick = { option, _ -> events += "pick ${option.key}" },
                onOpen = { events += "open" },
                agent = "Claude",
                onWrite = { option, text, _ -> events += "write ${option.key} $text" },
                onAnswerInComposer = { option ->
                    events += "composer ${option.key}"
                    takes
                },
                header = {}
            )
        }
    }

    private fun tapSays(hint: String) = SemanticsMatcher("a tap $hint") { node ->
        node.config.getOrElseNullable(SemanticsActions.OnClick) { null }?.label == hint
    }

    private fun highlighted(on: Boolean) = SemanticsMatcher("highlighted is $on") { node ->
        val state = node.config.getOrElse(SemanticsProperties.StateDescription) { "" }
        state.contains("Highlighted") == on
    }

    @Test
    fun aTextBoxMovesToTheMessageBoxInsteadOfAFieldInTheCard() {
        show(ask())
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        assertEquals(listOf("composer 3"), events)
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
    }

    @Test
    fun withNoMessageBoxToTakeItTheFieldOpensInTheCard() {
        show(ask(), takes = false)
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        assertEquals(listOf("composer 3"), events)
        compose.onNode(hasSetTextAction()).assertExists()
    }

    @Test
    fun aTextBoxSaysWhereItsAnswerIsWritten() {
        show(ask())
        compose.onNodeWithContentDescription("Option 3: Something else")
            .assert(tapSays("Writes the answer in the message box"))
        compose.onNodeWithContentDescription("Option 2: Steps")
            .assert(tapSays("Sends this answer to the agent"))
    }

    @Test
    fun withNoMessageBoxOnScreenATextBoxOpensAField() {
        show(ask(composer = false))
        compose.onNodeWithContentDescription("Option 3: Something else")
            .assert(tapSays("Opens a field to write an answer"))
    }

    @Test
    fun theBoxBeingWrittenIsMarkedPickedAndPointsBelow() {
        show(ask(composing = "3"))
        compose.onNodeWithText("Write it in the message box below.").assertExists()
        compose.onNodeWithContentDescription("Option 3: Something else")
            .assert(highlighted(true))
        compose.onNodeWithContentDescription("Option 1: Dots").assert(highlighted(false))
    }

    @Test
    fun withNothingWrittenBelowTheCardSaysNothingOfIt() {
        show(ask())
        compose.onNodeWithText("Write it in the message box below.").assertDoesNotExist()
        compose.onNodeWithContentDescription("Option 1: Dots").assert(highlighted(true))
    }

    @Test
    fun anotherOptionIsPickedAsBefore() {
        show(ask(composing = "3"))
        compose.onNodeWithContentDescription("Option 2: Steps").performClick()
        assertEquals(listOf("pick 2"), events)
    }

    @Test
    fun aPickManyQuestionKeepsItsTicks() {
        val colors = question.copy(
            options = listOf(
                AgentDialogOption("1", "Red", "", typed = false, checked = true),
                own.copy(key = "2", checked = false)
            ),
            submit = AgentDialogOption(AgentDialogOption.SUBMIT_KEY, "Submit", "", typed = false)
        )
        show(ask(colors, composing = "2"))
        compose.onNodeWithText("Write it in the message box below.").assertExists()
        compose.onNodeWithContentDescription("Option 2: Something else")
            .assert(highlighted(false))
    }

    @Test
    fun theProjectListsCardStillWritesInPlace() {
        compose.setContent {
            LpmTheme {
                AgentAskCard(
                    ask = ask(),
                    onPick = { option, _ -> events += "pick ${option.key}" },
                    onOpen = {},
                    agent = "Claude"
                )
            }
        }
        compose.onNodeWithContentDescription("Option 3: Type something.").performClick()
        compose.onNode(hasSetTextAction()).assertExists()
        assertEquals(emptyList<String>(), events)
    }
}
