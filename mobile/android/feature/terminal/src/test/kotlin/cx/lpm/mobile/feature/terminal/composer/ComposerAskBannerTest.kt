package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.amendBox
import cx.lpm.mobile.core.ui.answerPlaceholder
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The strip over the message box while it answers the agent's question (ComposerAskBanner.tsx). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ComposerAskBannerTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val own = AgentDialogOption("3", "Type something.", "", typed = true, input = true)
    private val plan = own.copy(key = "2", label = "Tell Claude what to change", approves = true)
    private val pickMany = own.copy(checked = false)
    private val yes = AgentDialogOption("1", "Yes", "", typed = false, amends = true)
        .amendBox("Claude")
    private val no = AgentDialogOption("2", "No", "", typed = false, amends = true)
        .amendBox("Claude")

    private fun target(
        option: AgentDialogOption,
        question: String = "Which badge?",
        details: List<String> = emptyList()
    ): AskAnswerTarget {
        val dialog = AgentDialog("d-1", question, details, listOf(option, own.copy(key = "4")))
        return AskAnswerTarget(AgentDialogRead("web", "t1", "k", 1, dialog), dialog, option)
    }

    private fun show(target: AskAnswerTarget, canSend: Boolean = true) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ComposerAskBanner(
                target = target,
                canSend = canSend,
                onApprove = { events += "approve" },
                onCancel = { events += "cancel" }
            )
        }
    }

    @Test
    fun aQuestionsOwnAnswerNamesTheQuestion() {
        show(target(own))
        compose.onNodeWithText("Your answer · Which badge?").assertExists()
        compose.onNodeWithText("Approve with this feedback").assertDoesNotExist()
    }

    @Test
    fun aQuestionWithNoLineOfItsOwnIsToldByItsLastDetail() {
        show(target(own, "", listOf("The palette", "Pick a color")))
        compose.onNodeWithText("Your answer · Pick a color").assertExists()
    }

    @Test
    fun withNothingToTellTheBannerShowsOnlyItsLabel() {
        show(target(own, " ", listOf("  ")))
        compose.onNodeWithText("Your answer").assertExists()
    }

    @Test
    fun aPickManyQuestionsOwnChoice() {
        show(target(pickMany, "Which colors?"))
        compose.onNodeWithText("Your own choice · Which colors?").assertExists()
    }

    @Test
    fun aPlanCanGoWithAYesOnceSomethingIsWritten() {
        show(target(plan, "Ready to code?"), canSend = false)
        compose.onNodeWithText("What to change · Ready to code?").assertExists()
        compose.onNodeWithText("Approve with this feedback").assertIsNotEnabled().performClick()
        assertEquals(emptyList<String>(), events)
    }

    @Test
    fun approvingAPlanAndPuttingTheAnswerAway() {
        show(target(plan, "Ready to code?"))
        compose.onNodeWithText("Approve with this feedback").assertIsEnabled().performClick()
        compose.onNodeWithContentDescription("Don't answer here").performClick()
        assertEquals(listOf("approve", "cancel"), events)
    }

    @Test
    fun wordsWithAPromptsYesOrNoSayWhatTheyTell() {
        var shown by mutableStateOf(target(yes, "Do you want to proceed?"))
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ComposerAskBanner(target = shown, canSend = true, onApprove = {}, onCancel = {})
            }
        }
        compose.onNodeWithText("What to do next · Do you want to proceed?").assertExists()
        compose.onNodeWithText("Approve with this feedback").assertDoesNotExist()
        shown = target(no, "Do you want to proceed?")
        compose.onNodeWithText("What to do instead · Do you want to proceed?").assertExists()
        compose.onNodeWithText("Approve with this feedback").assertDoesNotExist()
    }

    @Test
    fun aMessageForAYesOrANoOffersToGoWithEither() {
        val dialog =
            AgentDialog("d-1", "Proceed?", emptyList(), listOf(asks("1", "Yes"), asks("2", "No")))
        val choice = AskChoice(AgentDialogRead("web", "t1", "k", 1, dialog), dialog, "Claude")
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ComposerAskChoice(
                    choice,
                    canSend = true,
                    onPick = { events += "pick ${it.key}" },
                    onCancel = { events += "cancel" }
                )
            }
        }
        compose.onNodeWithText(
            "Claude waits for a yes or no · Your message goes with the answer"
        ).assertExists()
        compose.onNodeWithText("Send with Yes").performClick()
        compose.onNodeWithText("Send with No").performClick()
        compose.onNodeWithContentDescription("Don't send it now").performClick()
        assertEquals(listOf("pick 1", "pick 2", "cancel"), events)
    }

    private fun asks(key: String, label: String) =
        AgentDialogOption(key, label, "", typed = false, amends = true)

    @Test
    fun theMessageBoxSaysWhatItWrites() {
        compose.setContent {
            LpmTheme {
                Column {
                    listOf(plan, pickMany, own, yes, no).map(::target).forEach {
                        Text(it.option.answerPlaceholder("Claude"))
                    }
                }
            }
        }
        listOf(
            "Tell Claude what to change…",
            "Add your own choice…",
            "Type your own answer…",
            "Tell Claude what to do next…",
            "Tell Claude what to do instead…"
        ).forEach { compose.onNodeWithText(it).assertExists() }
    }

    @Test
    fun anAnswerThatDidntGoSaysWhy() {
        var problem: AskAnswerProblem? by mutableStateOf(AskAnswerProblem.Changed)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ComposerNotices(
                    state = ComposerUiState(askProblem = problem),
                    actions = ComposerNoticeActions(
                        onDismissWarning = {},
                        onDismissCommandNotice = {},
                        onDismissIssueError = {},
                        onDismissQueueError = {},
                        onDismissRewriteError = {},
                        onDismissUploadError = {},
                        onDismissRestore = {},
                        onDismissSlowLink = {},
                        onDismissAskProblem = { events += "dismiss" },
                        onDismissStayed = {},
                        onForgetClosed = {},
                        onReopenClosed = {},
                        onDismissTodo = {},
                        onOpenTodos = null,
                        onOpenDrafts = {},
                        onRestore = {}
                    )
                )
            }
        }
        compose.onNodeWithText("The question changed on screen. Look at it again.").assertExists()
        problem = AskAnswerProblem.Failed("Write an answer first.")
        compose.onNodeWithText("Couldn't answer: Write an answer first.").assertExists()
        compose.onNodeWithText("The agent is waiting", substring = true).assertDoesNotExist()
        problem = AskAnswerProblem.Unanswered
        compose.onNodeWithText("Answer the question first").assertExists()
        compose.onNodeWithText(
            "The agent is waiting for an answer, and Enter would pick the highlighted one. " +
                "Your message is still here."
        ).assertExists()
    }

    @OptIn(ExperimentalTestApi::class)
    @Test
    fun aKeyboardsEscPutsTheAnswerAway() {
        compose.setContent {
            Box(Modifier.escapePutsAnswerAway(answering = true) { events += "esc" }) {
                BasicTextField(rememberTextFieldState())
            }
        }
        compose.onNode(hasSetTextAction()).performClick()
        compose.onNode(hasSetTextAction()).performKeyInput { pressKey(Key.Escape) }
        assertEquals(listOf("esc"), events)
    }

    @OptIn(ExperimentalTestApi::class)
    @Test
    fun escIsLeftAloneWhenNothingIsAnswered() {
        compose.setContent {
            Box(Modifier.escapePutsAnswerAway(answering = false) { events += "esc" }) {
                BasicTextField(rememberTextFieldState())
            }
        }
        compose.onNode(hasSetTextAction()).performClick()
        compose.onNode(hasSetTextAction()).performKeyInput { pressKey(Key.Escape) }
        assertEquals(emptyList<String>(), events)
    }
}
