package cx.lpm.mobile.feature.automations.list

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AutomationsActionsScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun row(job: AutomationJob) = AutomationRowUi(
        job = job,
        scope = "storefront",
        status = "Every day at 03:00",
        statusTone = AutomationTone.Secondary
    )

    private fun show(state: AutomationsUiState) = showing { state }

    private fun showing(state: () -> AutomationsUiState) = compose.setContent {
        LpmTheme {
            AutomationsScreen(
                state = state(),
                refreshing = false,
                onRefresh = {},
                actions = AutomationsActions(
                    run = { events += "run ${it.id}" },
                    stop = { events += "stop ${it.id}" },
                    duplicate = { events += "duplicate ${it.id}" },
                    skipNext = { job, skip -> events += "skip ${job.id} $skip" },
                    remove = { events += "remove ${it.id}" },
                    pauseAll = { events += "pause $it" },
                    resumeAll = { events += "resume" },
                    runCreated = { events += "run created" }
                )
            )
        }
    }

    private fun pick(item: String) {
        compose.onNode(hasText("Nightly tests") and hasClickAction())
            .performTouchInput { longClick() }
        compose.onNodeWithText(item).performClick()
    }

    @Test
    fun pauseAllAsksForHowLong() {
        show(AutomationsUiState(loaded = true, read = listOf(row(job())), pausable = true))
        compose.onNodeWithContentDescription("New automation").assertExists()
        compose.onNodeWithContentDescription("Pause all").performClick()
        compose.onNodeWithText("Pause all automations").assertExists()
        compose.onNodeWithText("For an hour").assertExists()
        compose.onNodeWithText("Until I resume them").performClick()
        assertEquals(listOf("pause null"), events)
    }

    @Test
    fun aPauseSaysSoOverTheListAndResumes() {
        show(AutomationsUiState(loaded = true, read = listOf(row(job())), pausedUntil = ""))
        compose.onNodeWithText("Automations are paused.").assertExists()
        compose.onNodeWithText(
            "Nothing starts by itself until you resume them. Run now still works."
        ).assertExists()
        compose.onNodeWithContentDescription("Pause all").assertDoesNotExist()
        compose.onNodeWithText("Resume").performClick()
        assertEquals(listOf("resume"), events)
    }

    @Test
    fun aPauseWithAnEndSaysUntilWhen() {
        show(
            AutomationsUiState(
                loaded = true,
                read = listOf(row(job())),
                pausedUntil = "until 11:12 AM",
                pausing = true
            )
        )
        compose.onNodeWithText("Automations are paused until 11:12 AM.").assertExists()
        compose.onNodeWithText("Nothing starts by itself. Run now still works.").assertExists()
        compose.onNodeWithText("Resume").assertIsNotEnabled()
    }

    @Test
    fun aLongPressRunsDuplicatesAndRemoves() {
        show(AutomationsUiState(loaded = true, read = listOf(row(job()))))
        pick("Run now")
        pick("Duplicate")
        pick("Remove…")
        assertEquals(listOf("run nightly", "duplicate nightly", "remove nightly"), events)
    }

    @Test
    fun aLongPressLeavesOutTheNextRunAndPutsItBack() {
        var row by mutableStateOf(row(job()).copy(skip = AutomationSkipUi("Tomorrow 02:00", false)))
        showing { AutomationsUiState(loaded = true, read = listOf(row)) }
        pick("Skip next run")
        row = row.copy(skip = AutomationSkipUi("Tomorrow 02:00", skipped = true))
        compose.onNode(hasText("Nightly tests") and hasClickAction())
            .performTouchInput { longClick() }
        compose.onNodeWithText("Tomorrow 02:00").assertExists()
        compose.onNodeWithText("Don't skip").performClick()
        assertEquals(listOf("skip nightly true", "skip nightly false"), events)
    }

    @Test
    fun aLongPressStopsARunAndLeavesARepoAutomationInPlace() {
        show(
            AutomationsUiState(
                loaded = true,
                read = listOf(row(job(""""running":true,"source":"repo"""")))
            )
        )
        pick("Stop")
        compose.onNode(hasText("Nightly tests") and hasClickAction())
            .performTouchInput { longClick() }
        compose.onNodeWithText("Run now").assertDoesNotExist()
        compose.onNodeWithText("Remove…").assertDoesNotExist()
        assertEquals(listOf("stop nightly"), events)
    }

    @Test
    fun aNewAutomationIsOfferedToRun() {
        val created = AutomationCreatedUi(
            id = "nightly",
            name = "Docs",
            text = "Created. First run tomorrow at 3:00 AM.",
            canRun = true
        )
        show(AutomationsUiState(loaded = true, read = listOf(row(job())), created = created))
        compose.onNodeWithText("Created. First run tomorrow at 3:00 AM.").assertExists()
        compose.onNodeWithText("Run now").performClick()
        assertEquals(listOf("run created"), events)
    }

    @Test
    fun removingAsksFirstAndOffersTheCopiesToo() {
        compose.setContent {
            LpmTheme {
                AutomationRemoveQuestion(
                    job = job(""""source":"project","duplicate":true"""),
                    onRemove = { events += "remove, copies $it" },
                    onDismiss = {}
                )
            }
        }
        compose.onNodeWithText("Delete “Nightly tests”?").assertExists()
        compose.onNodeWithText("Remove it from this project. This can't be undone.").assertExists()
        compose.onNodeWithText("Delete with the copies its runs created").performClick()
        assertEquals(listOf("remove, copies true"), events)
    }
}
