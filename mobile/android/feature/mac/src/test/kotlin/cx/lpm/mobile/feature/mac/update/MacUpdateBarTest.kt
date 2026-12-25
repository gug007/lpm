package cx.lpm.mobile.feature.mac.update

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.BusyAgentPlace
import cx.lpm.mobile.core.model.LandedUpdate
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
class MacUpdateBarTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val opened = object : UriHandler {
        override fun openUri(uri: String) {
            events += uri
        }
    }
    private val offered = MacUpdateState(version = "0.6.10", canUpdate = true, newer = "0.6.12")

    private fun show(
        update: MacUpdateState,
        ready: Boolean = true,
        busy: List<BusyAgentPlace> = emptyList()
    ) = compose.setContent {
        LpmTheme {
            CompositionLocalProvider(LocalUriHandler provides opened) {
                MacUpdateBar(
                    state = MacUpdateUiState(update, ready = ready, macLabel = "Studio Mac"),
                    actions = MacUpdateBarActions(
                        install = { events += "install" },
                        cancel = { events += "cancel" },
                        dismiss = { events += "dismiss" },
                        busyPlaces = { busy },
                        schedule = { events += "schedule" },
                        unschedule = { events += "unschedule" }
                    )
                )
            }
        }
    }

    @Test
    fun aNewerReleaseOffersUpdateAndClose() {
        show(offered)
        compose.onNodeWithText("lpm 0.6.12 is available").assertExists()
        compose.onNodeWithText("This Mac runs 0.6.10").assertExists()
        compose.onNodeWithText("Update").performClick()
        compose.onNodeWithContentDescription("Close").performClick()
        assertEquals(listOf("install", "dismiss"), events)
    }

    @Test
    fun theBarIsAwayWhileTheMacIs() {
        show(offered, ready = false)
        compose.onNodeWithText("lpm 0.6.12 is available").assertDoesNotExist()
    }

    @Test
    fun theRestartShowsEvenWithTheMacAway() {
        show(offered.copy(phase = MacUpdatePhase.Restarting), ready = false)
        compose.onNodeWithText("Restarting lpm…").assertExists()
        compose.onNodeWithText("lpm Link reconnects when it's back").assertExists()
        compose.onNodeWithText("Cancel").assertDoesNotExist()
    }

    @Test
    fun aDownloadCanBeCancelledOnce() {
        show(offered.copy(phase = MacUpdatePhase.Downloading(-1)))
        compose.onNodeWithText("Updating to lpm 0.6.12").assertExists()
        compose.onNodeWithText("Downloading…").assertExists()
        compose.onNodeWithText("Cancel").assertIsEnabled().performClick()
        assertEquals(listOf("cancel"), events)
    }

    @Test
    fun cancellingWaitsGrayedOut() {
        show(offered.copy(phase = MacUpdatePhase.Checking, cancelling = true))
        compose.onNodeWithText("Cancelling…").assertExists()
        compose.onNodeWithText("Cancel").assertIsNotEnabled()
    }

    @Test
    fun installingCantBeStopped() {
        show(offered.copy(phase = MacUpdatePhase.Installing))
        compose.onNodeWithText("Installing lpm 0.6.12…").assertExists()
        compose.onNodeWithText("lpm restarts when it's done").assertExists()
        compose.onNodeWithText("Cancel").assertDoesNotExist()
    }

    @Test
    fun theNewReleaseLands() {
        show(
            MacUpdateState(
                version = "0.6.12",
                canUpdate = true,
                phase = MacUpdatePhase.Updated("0.6.12")
            )
        )
        compose.onNodeWithText("Updated to lpm 0.6.12").assertExists()
        compose.onNodeWithText("Restarted and reconnected").assertExists()
    }

    @Test
    fun aFailedInstallOffersTryAgain() {
        show(offered.copy(error = "The update didn't finish on Studio Mac. Try again."))
        compose.onNodeWithText("Couldn't update lpm").assertExists()
        compose.onNodeWithText("The update didn't finish on Studio Mac. Try again.").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        assertEquals(listOf("install"), events)
    }

    @Test
    fun aCheckFromTheMenuAnswersInTheBar() {
        show(offered.copy(newer = null, lookup = MacUpdateLookup.Checking))
        compose.onNodeWithText("Checking for updates…").assertExists()
        compose.onNodeWithContentDescription("Close").assertDoesNotExist()
    }

    @Test
    fun upToDateAndFailedChecksCanBeClosed() {
        show(offered.copy(newer = null, lookup = MacUpdateLookup.Failed("GitHub didn't answer.")))
        compose.onNodeWithText("Couldn't check for updates").assertExists()
        compose.onNodeWithText("GitHub didn't answer.").assertExists()
        compose.onNodeWithText("Update").assertDoesNotExist()
        compose.onNodeWithContentDescription("Close").performClick()
        assertEquals(listOf("dismiss"), events)
    }

    @Test
    fun busyAgentsAreWarnedAboutFirst() {
        show(
            offered,
            busy = listOf(BusyAgentPlace("web", "Web", 2), BusyAgentPlace("api", "API", 1))
        )
        compose.onNodeWithText("Update").performClick()
        compose.onNodeWithText("Agents are still running").assertExists()
        compose.onNodeWithText(
            "Updating restarts lpm on Studio Mac, which stops 3 agents mid-task in Web and API."
        ).assertExists()
        assertEquals(emptyList<String>(), events)
        compose.onNodeWithText("Update Anyway").performClick()
        assertEquals(listOf("install"), events)
    }

    @Test
    fun oneBusyAgentReadsInTheSingular() {
        show(offered, busy = listOf(BusyAgentPlace("web", "Web", 1)))
        compose.onNodeWithText("Update").performClick()
        compose.onNodeWithText("An agent is still running").assertExists()
        compose.onNodeWithText(
            "Updating restarts lpm on Studio Mac, which stops an agent mid-task in Web."
        ).assertExists()
    }

    @Test
    fun anOfferSaysItIsSafeNowAndInstallsWithoutAsking() {
        show(offered.copy(impact = RestartImpact(keeps = 2)))
        compose.onNodeWithText("Safe now · 2 agents keep running").assertExists()
        compose.onNodeWithText("This Mac runs 0.6.10").assertDoesNotExist()
        compose.onNodeWithText("Update").performClick()
        assertEquals(listOf("install"), events)
    }

    @Test
    fun nothingRunningKeepsTheVersionLine() {
        show(offered.copy(impact = RestartImpact()))
        compose.onNodeWithText("This Mac runs 0.6.10").assertExists()
        compose.onNodeWithText("Update").performClick()
        assertEquals(listOf("install"), events)
    }

    @Test
    fun actionsRunningWaitWithoutAsking() {
        val waits = listOf(RestartImpact.Wait("web", "web", "Run Tests"))
        show(offered.copy(impact = RestartImpact(waits = waits)))
        compose.onNodeWithText("Waits for Run Tests · then installs").assertExists()
        compose.onNodeWithText("Update After").performClick()
        assertEquals(listOf("schedule"), events)
    }

    @Test
    fun anAnswerOnItsWayHoldsTheOffer() {
        val waits = listOf(RestartImpact.Wait("web", "web", "Run Tests"))
        show(offered.copy(impact = RestartImpact(waits = waits), scheduling = true))
        compose.onNodeWithText("Update After").assertIsNotEnabled()
    }

    @Test
    fun whatWouldStopIsReviewedFirst() {
        val stops = listOf(RestartImpact.Stop("api", "api", agents = 1, terminals = 1))
        show(offered.copy(impact = RestartImpact(keeps = 1, stops = stops)))
        compose.onNodeWithText("1 agent and 1 terminal would stop · api").assertExists()
        compose.onNodeWithText("Review").performClick()
        compose.onNodeWithText("Updating now stops 1 agent and 1 terminal").assertExists()
        compose.onNodeWithText(
            "lpm restarts on Studio Mac, and these terminals don't keep running through it: " +
                "api (1 agent, 1 terminal). Agents there stop mid-task, and other programs end. " +
                "They were opened before “Keep agents running when lpm quits” was on; new " +
                "terminals keep running.\n\n1 agent keeps running through the restart, " +
                "and so do services."
        ).assertExists()
        assertEquals(emptyList<String>(), events)
        compose.onNodeWithText("Update When Done").performClick()
        compose.onNodeWithText("Review").performClick()
        compose.onNodeWithText("Update Anyway").performClick()
        assertEquals(listOf("schedule", "install"), events)
    }

    @Test
    fun programsThatNeverFinishCantBeWaitedFor() {
        val stops = listOf(RestartImpact.Stop("api", "api", agents = 0, terminals = 2))
        show(offered.copy(impact = RestartImpact(stops = stops)))
        compose.onNodeWithText("2 terminals would stop · api").assertExists()
        compose.onNodeWithText("Review").performClick()
        compose.onNodeWithText("Updating now stops 2 terminals").assertExists()
        compose.onNodeWithText("Update When Done").assertDoesNotExist()
        compose.onNodeWithText("Update Anyway").assertExists()
    }

    @Test
    fun aWaitingInstallShowsEvenAfterTheBarWasClosedAndCanBeCalledOff() {
        show(
            offered.copy(
                scheduled = ScheduledUpdate("0.6.12", waiting = "1 agent in api"),
                dismissed = "0.6.12",
                impact = RestartImpact(keeps = 1)
            )
        )
        compose.onNodeWithText("lpm 0.6.12 installs when done").assertExists()
        compose.onNodeWithText("Waiting for 1 agent in api").assertExists()
        compose.onNodeWithText("Safe now · 1 agent keeps running").assertDoesNotExist()
        compose.onNodeWithContentDescription("Close").assertDoesNotExist()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("unschedule"), events)
    }

    @Test
    fun aWaitingInstallWithNothingLeftStartsSoon() {
        show(offered.copy(scheduled = ScheduledUpdate("0.6.12")))
        compose.onNodeWithText("Starting soon").assertExists()
    }

    @Test
    fun anInstallRunningWinsOverTheWait() {
        show(
            offered.copy(
                scheduled = ScheduledUpdate("0.6.12"),
                phase = MacUpdatePhase.Downloading(-1)
            )
        )
        compose.onNodeWithText("Updating to lpm 0.6.12").assertExists()
        compose.onNodeWithText("Starting soon").assertDoesNotExist()
    }

    @Test
    fun theLandingSaysWhatTheRestartDid() {
        val landed = LandedUpdate(
            from = "0.6.10",
            to = "0.6.12",
            restart = LandedUpdate.Outcome(kept = 3, stopped = 1)
        )
        show(
            MacUpdateState(
                version = "0.6.12",
                canUpdate = true,
                phase = MacUpdatePhase.Updated("0.6.12"),
                landed = landed
            )
        )
        compose.onNodeWithText("3 agents kept running · 1 agent stopped mid-task").assertExists()
        compose.onNodeWithText("Restarted and reconnected").assertDoesNotExist()
    }

    @Test
    fun aNoteStaysWithWhatsNewAndCloseWhileTheMacIsThere() {
        val note = LandedUpdate("0.6.10", "2.17.0", LandedUpdate.Outcome(stopped = 1))
        show(offered.copy(version = "2.17.0", newer = "2.18.0", note = note))
        compose.onNodeWithText("Updated to lpm 2.17.0").assertExists()
        compose.onNodeWithText("1 agent stopped mid-task").assertExists()
        compose.onNodeWithText("Update").assertDoesNotExist()
        compose.onNodeWithContentDescription("Close").performClick()
        compose.onNodeWithText("What's New").performClick()
        assertEquals(
            listOf(
                "dismiss",
                "dismiss",
                "https://github.com/gug007/lpm/releases/tag/v2.17.0"
            ),
            events
        )
    }

    @Test
    fun aNoteWaitsForTheMacToBeThere() {
        show(offered.copy(note = LandedUpdate("0.6.9", "0.6.10")), ready = false)
        compose.onNodeWithText("Updated to lpm 0.6.10").assertDoesNotExist()
    }

    @Test
    fun aLandingOnAnotherReleaseSaysNothingOfIt() {
        val landed = LandedUpdate("0.6.9", "0.6.10", LandedUpdate.Outcome(kept = 3))
        show(
            MacUpdateState(
                version = "0.6.12",
                canUpdate = true,
                phase = MacUpdatePhase.Updated("0.6.12"),
                landed = landed
            )
        )
        compose.onNodeWithText("Restarted and reconnected").assertExists()
    }
}
