package cx.lpm.mobile.core.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextInput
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

/** Answers written in the card (PROTOCOL.md, Answering in words; the desktop's ConversationAskInput). */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskInputTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val own = AgentDialogOption(
        "3",
        "Type something.",
        "",
        typed = true,
        input = true,
        text = ""
    )
    private val chat = AgentDialogOption("4", "Chat about this", "", typed = true, chat = true)
    private val plan = AgentDialogOption(
        "2",
        "Tell Claude what to change",
        "",
        typed = true,
        input = true,
        text = "",
        approves = true
    )
    private val question = AgentDialog(
        id = "d-1",
        question = "Which badge?",
        details = emptyList(),
        options = listOf(AgentDialogOption("1", "Dots", "", typed = false), plan, own, chat)
    )

    private fun ask(dialog: AgentDialog = question, input: Boolean = true) =
        AgentAsk(AgentDialogRead("web", "t-1", "claude_code_t-1", 42, dialog), input = input)

    private fun show(ask: AgentAsk, inConversation: Boolean = true) = compose.setContent {
        LpmTheme {
            AgentAskCard(
                ask = ask,
                onPick = { option, _ -> events += "pick ${option.key}" },
                onOpen = { events += "open" },
                agent = "Claude",
                onWrite = { option, text, approve ->
                    events += "write ${option.key} $text $approve"
                },
                onChat = { events += "chat" },
                header = if (inConversation) ({}) else null
            )
        }
    }

    @Test
    fun aTextBoxOpensAFieldInTheCardAndSendsWhatsWritten() {
        show(ask())
        compose.onNodeWithText("Type your own answer", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        assertEquals(emptyList<String>(), events)

        compose.onNodeWithText("Send").assertIsNotEnabled()
        compose.onNodeWithText("Approve with this feedback").assertDoesNotExist()
        val field = compose.onNodeWithContentDescription("Your answer")
        field.performTextReplacement("Step names")
        compose.onNodeWithText("Send").assertIsEnabled().performClick()
        field.performImeAction()
        field.performTextInput("\n")
        field.assertTextEquals("Step names")
        assertEquals(List(3) { "write 3 Step names false" }, events)
    }

    @Test
    fun aPastedNewlineReadsAsASpace() {
        show(ask())
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        val field = compose.onNodeWithContentDescription("Your answer")
        field.performTextReplacement("Two\nlines")
        field.assertTextEquals("Two lines")
        assertEquals(emptyList<String>(), events)
    }

    @Test
    fun aPlansBoxCanGoWithAYes() {
        show(ask())
        compose.onNodeWithText("Write what should change", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Option 2: Tell Claude what to change").performClick()
        compose.onAllNodesWithText("Tell Claude what to change", useUnmergedTree = true)
            .assertCountEquals(2)
        compose.onNodeWithContentDescription("What to change").performTextReplacement("Keep tests")
        compose.onNodeWithText("Approve with this feedback").performClick()
        assertEquals(listOf("write 2 Keep tests true"), events)
    }

    @Test
    fun cancelClosesTheField() {
        show(ask())
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNodeWithText("Cancel").performClick()
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        assertEquals(emptyList<String>(), events)
    }

    @Test
    fun chatAboutThisPicksThenMovesToTheReply() {
        show(ask())
        compose.onNodeWithText("Close the question and reply in a message", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithContentDescription("Option 4: Chat about this").performClick()
        assertEquals(listOf("pick 4", "chat"), events)
    }

    @Test
    fun anOlderMacStillAnswersTypedOptionsInTheTab() {
        show(ask(input = false))
        compose.onAllNodesWithText("Type it in the terminal", useUnmergedTree = true)
            .assertCountEquals(3)
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNodeWithContentDescription("Option 4: Chat about this").performClick()
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        assertEquals(listOf("pick 3", "open", "pick 4", "open"), events)
    }

    @Test
    fun aBoxInAPickManyQuestionAddsAndStartsWithItsText() {
        val box = own.copy(checked = true, text = "Teal")
        val colors = question.copy(
            options = listOf(
                AgentDialogOption("1", "Red", "", typed = false, checked = false),
                box
            ),
            submit = AgentDialogOption(AgentDialogOption.SUBMIT_KEY, "Submit", "", typed = false)
        )
        show(ask(colors))
        compose.onNodeWithText("“Teal”", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNodeWithText("Add your own choice", useUnmergedTree = true).assertDoesNotExist()
        val field = compose.onNodeWithContentDescription("Your own choice")
        field.assertTextEquals("Teal")
        field.performTextReplacement("")
        compose.onNodeWithText("Send it empty to remove your choice", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithText("Add").assertIsEnabled().performClick()
        assertEquals(listOf("write 3  false"), events)
    }

    @Test
    fun theFieldClosesOnceTheMacTookTheAnswer() {
        var current by mutableStateOf(ask())
        compose.setContent {
            LpmTheme {
                AgentAskCard(
                    ask = current,
                    onPick = { _, _ -> },
                    onOpen = {},
                    agent = "Claude",
                    header = {}
                )
            }
        }
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNode(hasSetTextAction()).assertExists()
        current = current.copy(picking = "3")
        compose.onNodeWithText("Send").assertIsNotEnabled()
        current = current.copy(picking = null, acting = true, written = "r-1")
        compose.onNode(hasSetTextAction()).assertDoesNotExist()

        current = current.copy(acting = false)
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNode(hasSetTextAction()).assertExists()
    }

    @Test
    fun theProjectListsCardWritesInPlaceToo() {
        show(ask(), inConversation = false)
        compose.onNodeWithContentDescription("Option 3: Type something.").performClick()
        compose.onNodeWithContentDescription("Your answer").performTextReplacement("Dots")
        compose.onNodeWithText("Send").performClick()
        compose.onNodeWithContentDescription("Option 4: Chat about this").performClick()
        assertEquals(listOf("write 3 Dots false", "pick 4", "chat"), events)
    }
}
