package cx.lpm.mobile.feature.projects.list

import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.data.link.clockStamp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.feature.projects.project
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AwayMachineTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val seen = Instant.now()

    private fun show(
        trouble: MachineTrouble,
        step: MachineTrouble.Step? = trouble.step,
        stepEnabled: Boolean = true,
        wakeHint: WakeHint? = null
    ) {
        val header = ProjectsListRow.MachineEntry(
            slug = "mini",
            name = "Mac mini",
            linuxHost = false,
            detail = null,
            count = null,
            opensOnlyBySwitching = false,
            canOpen = false,
            expanded = true,
            trouble = MachineTroubleEntry(
                trouble,
                away = true,
                step,
                stepEnabled,
                seen,
                "Studio",
                wakeHint = wakeHint
            )
        )
        val row = ProjectsListRow.MachineProjectEntry(
            "mini",
            project("home-lab"),
            agents = emptyList(),
            canOpen = false,
            stale = false,
            away = true
        )
        compose.setContent {
            LpmTheme {
                ProjectsScreen(
                    state = ProjectsUiState(
                        rows = listOf(header, row),
                        listIsEmpty = false,
                        loaded = true
                    ),
                    refreshing = false,
                    onRefresh = {},
                    onExitDemo = {},
                    machineActions = MachineActions(
                        toggle = { slug, open -> events += "toggle $slug $open" },
                        step = { events += "step $it" }
                    )
                )
            }
        }
    }

    private val asleep = MachineTrouble("Not responding", step = MachineTrouble.Step.Wake)

    @Test
    fun anAwayMachineSaysWhyAndWhenItWasLastSeenWithOneButton() {
        show(asleep)
        compose.onNodeWithText("Not responding · Last seen ${seen.clockStamp(Instant.now())}")
            .assertExists()
        compose.onNodeWithContentDescription("Wake Mac mini").performClick()
        compose.onNodeWithText("Mac mini").performClick()
        assertEquals(listOf("step mini", "toggle mini true"), events)
        compose.onNodeWithText("Mac mini").performTouchInput { longClick() }
        compose.onNodeWithText("Switch to Mac mini").assertDoesNotExist()
    }

    @Test
    fun itsProjectsOnlyShowThatTheyAreThere() {
        show(asleep)
        compose.onNodeWithContentDescription("home-lab, not connected").assertHasNoClickAction()
    }

    @Test
    fun theStepWaitsWhileTheMacThatTakesItIsAway() {
        show(asleep, stepEnabled = false)
        compose.onNodeWithContentDescription("Wake Mac mini").assertIsNotEnabled()
    }

    @Test
    fun aFailedWakeSaysWhatToCheckUnderItsProjects() {
        show(MachineTrouble.DidntWake, wakeHint = WakeHint.Mac)
        compose.onNodeWithText(
            "It may be shut down or running on battery, or Wake for network access may be off in its Battery or Energy settings."
        ).assertExists()
    }

    @Test
    fun whatOnlyTheMacCanFixSaysWhere() {
        show(MachineTrouble("Identity changed", step = MachineTrouble.Step.Settings), step = null)
        compose.onNodeWithText("Identity changed. Check it in lpm on Studio.", substring = true)
            .assertExists()
    }
}
