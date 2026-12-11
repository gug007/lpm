package cx.lpm.mobile.feature.mac.update

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RestartImpact
import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.feature.mac.data.MacUpdateLookup
import cx.lpm.mobile.feature.mac.data.MacUpdatePhase
import cx.lpm.mobile.feature.mac.data.MacUpdateState
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class MacUpdateSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val upToDate = MacUpdateState(version = "0.6.10", canUpdate = true)

    private fun show(update: MacUpdateState, ready: Boolean = true) = compose.setContent {
        LpmTheme {
            Column {
                MacUpdateSection(
                    state = MacUpdateUiState(update, ready = ready, macLabel = "Studio Mac"),
                    actions = MacUpdateBarActions(
                        install = { events += "install" },
                        cancel = { events += "cancel" },
                        schedule = { events += "schedule" },
                        unschedule = { events += "unschedule" }
                    )
                )
            }
        }
    }

    @Test
    fun anUpToDateMacSaysSoWithTheRestartWarning() {
        show(upToDate)
        compose.onNodeWithText("lpm").assertExists()
        compose.onNodeWithText("Version").assertExists()
        compose.onNodeWithText("0.6.10").assertExists()
        compose.onNodeWithText("Status").assertExists()
        compose.onNodeWithText("Up to date").assertExists()
        compose.onNodeWithText(
            "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
        ).assertExists()
    }

    @Test
    fun aMacThatKeepsItsAgentsSaysTheyKeepGoing() {
        show(upToDate.copy(keepsAgents = true))
        compose.onNodeWithText(
            "Updating restarts lpm there. Agents and running services keep going."
        )
            .assertExists()
        compose.onNodeWithText(
            "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
        ).assertDoesNotExist()
    }

    @Test
    fun aMacThatCantUpdateOnlyShowsItsVersion() {
        show(upToDate.copy(canUpdate = false))
        compose.onNodeWithText("0.6.10").assertExists()
        compose.onNodeWithText("Status").assertDoesNotExist()
        compose.onNodeWithText(
            "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
        ).assertDoesNotExist()
    }

    @Test
    fun noVersionNoSection() {
        show(MacUpdateState())
        compose.onNodeWithText("Version").assertDoesNotExist()
    }

    @Test
    fun aNewerReleaseIsStillOfferedAfterTheBarWasClosed() {
        show(upToDate.copy(newer = "0.6.12", dismissed = "0.6.12"))
        compose.onNodeWithText("Update to 0.6.12").performClick()
        assertEquals(listOf("install"), events)
    }

    @Test
    fun aDownloadCountsItsPercentAndCanBeCancelled() {
        show(upToDate.copy(newer = "0.6.12", phase = MacUpdatePhase.Downloading(42)))
        compose.onNodeWithText("Downloading · 42%").assertExists()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("cancel"), events)
    }

    @Test
    fun theRestartAndTheLandingRead() {
        show(upToDate.copy(phase = MacUpdatePhase.Updated("0.6.12")))
        compose.onNodeWithText("Updated to 0.6.12").assertExists()
    }

    @Test
    fun aFailureShowsUnderTheStatus() {
        show(upToDate.copy(newer = "0.6.12", error = "Another install is running."))
        compose.onNodeWithText("Another install is running.").assertExists()
        compose.onNodeWithText("Update to 0.6.12").assertExists()
    }

    @Test
    fun anOfferSaysWhetherNowIsAGoodTime() {
        val stops = listOf(RestartImpact.Stop("api", "API", agents = 2, terminals = 0))
        show(upToDate.copy(newer = "0.6.12", impact = RestartImpact(stops = stops)))
        compose.onNodeWithText("2 agents would stop · API").assertExists()
        compose.onNodeWithText(
            "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
        ).assertDoesNotExist()
    }

    @Test
    fun nothingRunningSaysAgentsKeepGoing() {
        show(upToDate.copy(newer = "0.6.12", impact = RestartImpact()))
        compose.onNodeWithText(
            "Updating restarts lpm there. Agents and running services keep going."
        ).assertExists()
    }

    @Test
    fun actionsRunningAreReviewedBeforeUpdatingNow() {
        val waits = listOf(RestartImpact.Wait("web", "web", "Run Tests"))
        show(upToDate.copy(newer = "0.6.12", impact = RestartImpact(keeps = 3, waits = waits)))
        compose.onNodeWithText("Waits for Run Tests · then installs").assertExists()
        compose.onNodeWithText("Update to 0.6.12").performClick()
        compose.onNodeWithText("Run Tests is still running").assertExists()
        compose.onNodeWithText(
            "Run Tests runs inside lpm, so the restart stops it.\n\n" +
                "3 agents keep running through the restart, and so do services."
        ).assertExists()
        compose.onNodeWithText("Update Anyway").assertDoesNotExist()
        compose.onNodeWithText("Update Now").performClick()
        compose.onNodeWithText("Update to 0.6.12").performClick()
        compose.onNodeWithText("Update When Done").performClick()
        assertEquals(listOf("install", "schedule"), events)
    }

    @Test
    fun aWaitingInstallSaysWhatItWaitsForAndCanBeCalledOff() {
        show(
            upToDate.copy(
                newer = "0.6.12",
                scheduled = ScheduledUpdate("0.6.12", waiting = "1 action in web"),
                impact = RestartImpact(keeps = 1)
            )
        )
        compose.onNodeWithText("Installs when done").assertExists()
        compose.onNodeWithText("Waiting for 1 action in web").assertExists()
        compose.onNodeWithText("Update to 0.6.12").assertDoesNotExist()
        compose.onNodeWithText(
            "Updating restarts lpm there, which stops agents mid-task. Running services keep going."
        ).assertExists()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("unschedule"), events)
    }

    @Test
    fun theMenuChecksOnlyWhileItCan() {
        compose.setContent {
            LpmTheme {
                ContextMenu(expanded = true, onDismissRequest = {}) {
                    MacUpdateMenuItem(
                        MacUpdateUiState(upToDate, ready = true),
                        onCheck = { events += "check" }
                    )
                    MacUpdateMenuItem(
                        MacUpdateUiState(
                            upToDate.copy(lookup = MacUpdateLookup.Checking),
                            ready = true
                        ),
                        onCheck = { events += "busy" }
                    )
                    MacUpdateMenuItem(
                        MacUpdateUiState(upToDate.copy(canUpdate = false), ready = true),
                        onCheck = { events += "never" }
                    )
                }
            }
        }
        val rows = compose.onAllNodesWithText("Check for lpm Updates…")
        rows.assertCountEquals(2)
        rows[1].assertIsNotEnabled()
        rows[0].performClick()
        assertEquals(listOf("check"), events)
    }
}
