package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.feature.automations.FollowupComposer
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AutomationConversationScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val sent = mutableListOf<String>()

    private fun message(
        at: Long,
        question: String = "",
        quiet: Boolean = false,
        output: String = "## Summary\nAll **25** tests passed in `6.9s`.",
        check: CheckFailureUi? = null
    ) = MessageUi(
        at = at,
        question = question,
        output = output,
        quiet = quiet,
        label = "Done",
        tone = AutomationTone.Green,
        duration = "1 min 12 sec",
        cost = null,
        condensed = false,
        clock = "Today at 3:00 AM",
        check = check
    )

    private val runs = mutableListOf<Long>()

    private fun going(run: String) =
        job(""""runKind":"prompt","running":true,"liveRuns":[{"project":"storefront",$run}]""")

    private fun show(state: AutomationConversationUiState) = compose.setContent {
        LpmTheme {
            AutomationConversationScreen(
                state = state,
                onBack = {},
                onStop = { sent += "stop" },
                onWatch = { runs += it },
                onRunAgain = { sent += "run again" },
                onContinue = { sent += "continue" },
                onSendCheck = { sent += it },
                composer = {
                    ReplyBar(
                        FollowupComposer(
                            session = SessionKey.Live,
                            composerId = "automation:storefront:nightly:1",
                            project = "storefront",
                            label = "Nightly tests",
                            disabled = state.sending,
                            placeholder = if (state.sending) {
                                "Automation is running…"
                            } else {
                                "Reply to this run"
                            },
                            onSend = { sent += it }
                        )
                    )
                }
            )
        }
    }

    @Test
    fun turnsReadTopToBottomAndAReplyGoesOut() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"prompt""""),
                messages = listOf(
                    message(1),
                    message(2, question = "Why?", quiet = true, output = "Because it's green.")
                )
            )
        )
        compose.onNodeWithText("Nightly tests").assertExists()
        compose.onNodeWithText("Summary").assertExists()
        compose.onNodeWithText("Why?").assertExists()
        compose.onNodeWithText("All 25 tests passed in 6.9s.").assertExists()
        compose.onNodeWithText("Reply to this run").assertExists()
        compose.onNode(hasSetTextAction()).performTextInput("  Run it again  ")
        compose.onNodeWithContentDescription("Send").performClick()
        assertEquals(listOf("Run it again"), sent)
    }

    @Test
    fun anEndedRunGoesAgainOrOnInATerminal() {
        show(
            AutomationConversationUiState(
                job = job(),
                messages = listOf(message(1).copy(label = "Stopped", startedBy = "Run by hand")),
                runActions = RunActionsUi(runAgain = true, terminal = true, continuedIn = "blog")
            )
        )
        compose.onNodeWithText("Run by hand").assertExists()
        compose.onNodeWithText("Run again").performClick()
        compose.onNodeWithText("Continue in terminal").performClick()
        compose.onNodeWithText("It goes on in a new tab in blog.").assertExists()
        assertEquals(listOf("run again", "continue"), sent)
    }

    @Test
    fun aRunThatCantGoAgainSaysWhy() {
        val blocked = "Turn it on to run it"
        show(
            AutomationConversationUiState(
                job = job(),
                messages = listOf(message(1)),
                runActions = RunActionsUi(runAgain = true, blocked = blocked)
            )
        )
        compose.onNodeWithText("Run again").assertIsNotEnabled()
        compose.onNodeWithText(blocked).assertExists()
        compose.onNodeWithText("Continue in terminal").assertDoesNotExist()
    }

    @Test
    fun copyingConfirmsWithACheckmark() {
        show(AutomationConversationUiState(job = job(), messages = listOf(message(1))))
        compose.onNodeWithContentDescription("Copy message").performClick()
        compose.onNodeWithContentDescription("Copied").assertExists()
    }

    @Test
    fun aPendingReplyWaitsAndHoldsTheComposer() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"prompt""""),
                messages = listOf(message(1)),
                pendingMessage = "And now?",
                sending = true
            )
        )
        compose.onNodeWithText("And now?").assertExists()
        compose.onNodeWithText("Waiting for reply…").assertExists()
        compose.onNodeWithText("Automation is running…").assertExists()
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
    }

    private val failed = CheckFailureUi(
        command = "npm run check-links",
        exit = "exit 1",
        said = "1 broken link",
        agent = "Claude",
        prompt = "Fix the link"
    )

    @Test
    fun aFailedCheckSaysWhyAndGoesBackToTheAgent() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"prompt""""),
                messages = listOf(message(1, output = "Published.", check = failed))
            )
        )
        compose.onNodeWithText("Check failed").assertExists()
        compose.onNodeWithText("npm run check-links").assertExists()
        compose.onNodeWithText("exit 1").assertExists()
        compose.onNodeWithText("1 broken link").assertExists()
        compose.onNodeWithText("Send to Claude").performClick()
        assertEquals(listOf("Fix the link"), sent)
        compose.onNodeWithText("Copy").performClick()
        compose.onNodeWithText("Copied").assertExists()
    }

    @Test
    fun aFailedCheckNoAgentCanFixOnlyCopies() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"cmd""""),
                messages = listOf(
                    message(1, output = "Published.", check = failed.copy(prompt = null))
                )
            )
        )
        compose.onNodeWithText("Send to Claude").assertDoesNotExist()
        compose.onNodeWithText("Copy").assertExists()
    }

    @Test
    fun aReplyUnderWayShowsItsTimeAndStops() {
        val job = going(""""since":1,"follows":1,"question":"And now?"""")
        show(
            AutomationConversationUiState(
                job = job,
                messages = listOf(message(1)),
                pendingMessage = "And now?",
                here = job.runHere("storefront"),
                live = "Looking at the lockfile.",
                canStop = true,
                sending = true
            )
        )
        compose.onNodeWithText("And now?").assertExists()
        compose.onNodeWithText("Running — ", substring = true).assertExists()
        compose.onNodeWithText("Looking at the lockfile.").assertExists()
        compose.onNodeWithText("Replying…").assertDoesNotExist()
        compose.onNodeWithText("Stop").performClick()
        assertEquals(listOf("stop"), sent)
    }

    @Test
    fun anotherRunGoingIsWatchedOnItsOwnPage() {
        val job = going(""""since":1""")
        show(
            AutomationConversationUiState(
                job = job,
                messages = listOf(message(1)),
                here = job.runHere("storefront"),
                otherRun = job.liveRuns!!.single(),
                sending = true
            )
        )
        compose.onNodeWithText("A newer run is going.", substring = true).assertExists()
        compose.onNodeWithText("Stop").assertDoesNotExist()
        compose.onNodeWithText("Watch it").performClick()
        assertEquals(listOf(AUTOMATION_LIVE_RUN), runs)
    }

    @Test
    fun aCommandsOutputKeepsItsLines() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"cmd""""),
                messages = listOf(message(1, output = "a  b\n  c\n").copy(command = true))
            )
        )
        compose.onNodeWithText("a  b\n  c").assertExists()
        compose.onNodeWithContentDescription("Copy output").assertExists()
    }

    @Test
    fun aCommandRunHasNoComposer() {
        show(
            AutomationConversationUiState(
                job = job(""""runKind":"cmd""""),
                messages = listOf(message(1))
            )
        )
        compose.onNodeWithText("Reply to this run").assertDoesNotExist()
    }
}
