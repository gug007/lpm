package cx.lpm.mobile.core.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextReplacement
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentDialogTab
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Words written in the card's own field and not sent yet (the desktop's askDrafts). */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskDraftsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun own(checked: Boolean? = null, text: String = "") = AgentDialogOption(
        "3",
        "Something else",
        "",
        typed = true,
        checked = checked,
        input = true,
        text = text
    )

    private val submit =
        AgentDialogOption(AgentDialogOption.SUBMIT_KEY, "Submit", "", typed = false)

    private fun question(tab: Int, question: String) = AgentDialog(
        id = "q-$tab",
        question = question,
        details = emptyList(),
        options = listOf(AgentDialogOption("1", "Default", "", typed = false), own()),
        tabs = listOf("Color", "Size", "Submit").mapIndexed { i, label ->
            AgentDialogTab(label, done = i == 2, current = i == tab)
        }
    )

    private val color = question(0, "Which color?")
    private val size = question(1, "Which size?")

    private fun pages(login: Boolean = false, own: AgentDialogOption = own(checked = false)) =
        AgentDialog(
            id = "p-$login-${own.text}",
            question = "Which pages?",
            details = emptyList(),
            options = listOf(
                AgentDialogOption("1", "Login", "", typed = false, checked = login),
                own
            ),
            submit = submit
        )

    private var current by mutableStateOf(ask(color))

    private fun ask(dialog: AgentDialog, ts: Long = 42) = AgentAsk(
        AgentDialogRead("web", "t-1", "claude_code_t-1", ts, dialog),
        input = true,
        form = true
    )

    private fun show(ask: AgentAsk): StateRestorationTester {
        current = ask
        return StateRestorationTester(compose).apply {
            setContent {
                LpmTheme {
                    AgentAskCard(
                        ask = current,
                        onPick = { option, adding ->
                            events += "pick ${option.label}"
                            if (adding != null) {
                                events += "with ${adding.option.key} ${adding.text}"
                            }
                        },
                        onOpen = {},
                        agent = "Claude",
                        onWrite = { option, text, _ -> events += "write ${option.key} $text" },
                        onForm = { events += "form ${it.kind}" },
                        end = {}
                    )
                }
            }
        }
    }

    private fun write(text: String) {
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNode(hasSetTextAction()).performTextReplacement(text)
    }

    @Test
    fun aHalfWrittenAnswerStaysWithItsQuestionOfTheForm() {
        show(ask(color))
        write("A warm green")
        current = ask(size)
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        current = ask(color)
        compose.onNode(hasSetTextAction()).assertTextEquals("A warm green")
        compose.onNodeWithText("Send").performClick()
        assertEquals(listOf("write 3 A warm green"), events)
    }

    @Test
    fun turningThePhoneKeepsWhatsWritten() {
        val screen = show(ask(color))
        write("A warm green")
        screen.emulateSavedInstanceStateRestore()
        compose.onNode(hasSetTextAction()).assertTextEquals("A warm green")
    }

    @Test
    fun theSameQuestionAskedAgainStartsEmpty() {
        show(ask(color))
        write("A warm green")
        current = ask(color, ts = 50)
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNode(hasSetTextAction()).assertTextEquals("Type your own answer", "")
    }

    @Test
    fun anOwnChoiceWrittenAndNotAddedGoesWithSubmit() {
        show(ask(pages()))
        write("and the blog")
        compose.onNodeWithContentDescription("Option 1: Login").performClick()
        current = ask(pages(login = true))
        compose.onNode(hasSetTextAction()).assertTextEquals("and the blog")
        compose.onNodeWithText("Submit", useUnmergedTree = true).performClick()
        assertEquals(listOf("pick Login", "pick Submit", "with 3 and the blog"), events)
    }

    @Test
    fun anOwnChoiceAlreadyAddedIsLeftToSubmit() {
        show(ask(pages(own = own(checked = true, text = "Blog"))))
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNodeWithText("Submit", useUnmergedTree = true).performClick()
        assertEquals(listOf("pick Submit"), events)
    }

    @Test
    fun anAddedChoiceIsTakenBackByEmptyingIt() {
        show(ask(pages(own = own(checked = true, text = "Blog"))))
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        compose.onNode(hasSetTextAction()).performTextReplacement("")
        compose.onNodeWithText("Add").performClick()
        compose.onNodeWithText("Submit", useUnmergedTree = true).performClick()
        assertEquals(listOf("write 3 ", "pick Submit", "with 3 "), events)
    }

    @Test
    fun anAnswerTooLongIsSaidKeptWholeAndNotSent() {
        show(ask(pages()))
        val long = "a".repeat(1_001)
        write(long)
        compose.onNodeWithText("That answer is too long. Keep it under 1,000 characters.")
            .assertExists()
        compose.onNodeWithText("Add").assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performImeAction()
        compose.onNodeWithText("Submit", useUnmergedTree = true).performClick()
        assertEquals(emptyList<String>(), events)
        compose.onNode(hasSetTextAction()).assertTextEquals(long)
        compose.onNode(hasSetTextAction()).performTextReplacement("a".repeat(1_000))
        compose.onNodeWithText("Add").performClick()
        assertEquals(listOf("write 3 " + "a".repeat(1_000)), events)
    }

    @Test
    fun aSingleQuestionCanBeCancelled() {
        show(ask(question(0, "Which color?").copy(tabs = null)))
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("form cancel"), events)
    }

    @Test
    fun aPermissionPromptHasItsNoAndNoCancel() {
        val prompt = AgentDialog(
            "p-1",
            "Do you want to proceed?",
            listOf("npm test"),
            listOf(
                AgentDialogOption("1", "Yes", "", typed = false),
                AgentDialogOption("2", "No", "", typed = false)
            )
        )
        show(ask(prompt))
        compose.onNodeWithText("Cancel").assertDoesNotExist()
    }
}
