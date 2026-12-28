package cx.lpm.mobile.core.ui

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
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

/**
 * "Or answer with a note:" under a permission prompt (PROTOCOL.md, Answering in words; the
 * desktop's ConversationAskAmends).
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskAmendsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val prompt = AgentDialog(
        id = "p-1",
        question = "Do you want to proceed?",
        details = listOf("npm test"),
        options = listOf(
            AgentDialogOption("1", "Yes", "", typed = false, selected = true, amends = true),
            AgentDialogOption("2", "Yes, and don't ask again for npm test", "", typed = false),
            AgentDialogOption("3", "No", "", typed = false, amends = true)
        )
    )

    private fun ask(amend: Boolean = true, composer: Boolean = false) = AgentAsk(
        AgentDialogRead("web", "t-1", "claude_code_t-1", 42, prompt),
        input = true,
        amend = amend,
        composer = composer
    )

    private fun show(ask: AgentAsk, inComposer: Boolean = false, inConversation: Boolean = true) =
        compose.setContent {
            LpmTheme {
                AgentAskCard(
                    ask = ask,
                    onPick = { option, _ -> events += "pick ${option.key}" },
                    onOpen = { events += "open" },
                    agent = "Claude",
                    onWrite = { option, text, approve ->
                        events += "write ${option.key} ${option.amends} $text $approve"
                    },
                    onAnswerInComposer = if (inComposer) {
                        { option ->
                            events += "compose ${option.key} ${option.label}"
                            true
                        }
                    } else {
                        null
                    },
                    header = if (inConversation) ({}) else null
                )
            }
        }

    @Test
    fun theYesAndTheNoOfferWordsForTheAgent() {
        show(ask())
        compose.onNodeWithText("Or answer with a note:").assertExists()
        compose.onNodeWithText("Yes, and tell Claude what to do next").assertIsEnabled()
        compose.onNodeWithText("No, and tell Claude what to do differently").assertIsEnabled()
    }

    @Test
    fun aMacWithoutAgentDialogAmendOffersNone() {
        show(ask(amend = false))
        compose.onNodeWithText("Or answer with a note:").assertDoesNotExist()
        compose.onNodeWithText("Yes, and tell Claude what to do next").assertDoesNotExist()
    }

    @Test
    fun theProjectListsCardOffersNone() {
        show(ask(), inConversation = false)
        compose.onNodeWithText("Or answer with a note:").assertDoesNotExist()
        compose.onNodeWithContentDescription("Option 1: Yes").assertExists()
    }

    @Test
    fun aNoteToTheNoIsWrittenInTheCardWithoutApproving() {
        show(ask())
        compose.onNodeWithText("No, and tell Claude what to do differently").performClick()
        compose.onNodeWithText("Approve with this feedback").assertDoesNotExist()
        compose.onNodeWithText("Tell Claude what to do instead", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithContentDescription("What to do instead")
            .performTextReplacement("Run the linter first")
        compose.onNodeWithText("Send").performClick()
        assertEquals(listOf("write 3 true Run the linter first false"), events)
    }

    @Test
    fun aNoteToTheYesSaysWhatToDoNext() {
        show(ask())
        compose.onNodeWithText("Yes, and tell Claude what to do next").performClick()
        compose.onNodeWithText("Tell Claude what to do next", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithContentDescription("What to do next").assertExists()
        compose.onNodeWithText("Cancel").performClick()
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        assertEquals(emptyList<String>(), events)
    }

    @Test
    fun withTheMessageBoxBelowTheNoteIsWrittenThere() {
        show(ask(composer = true), inComposer = true)
        compose.onNodeWithText("Yes, and tell Claude what to do next").performClick()
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        assertEquals(listOf("compose 1 Yes, and tell Claude what to do next"), events)
    }
}
