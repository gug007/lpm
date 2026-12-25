package cx.lpm.mobile.feature.mac.keepawake

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.feature.mac.data.KeepAwakeState
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class KeepAwakeSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private val lid = "Closing a laptop's lid still puts it to sleep."

    private fun show(power: MacKeepAwake.Power) = compose.setContent {
        LpmTheme {
            KeepAwakeSection(
                state = KeepAwakeUiState(
                    KeepAwakeState(
                        MacKeepAwake(
                            supported = true,
                            mode = MacKeepAwake.Mode.Agents,
                            active = true,
                            agents = 2,
                            endsIn = null,
                            tailMinutes = 5,
                            floor = 20,
                            power = power
                        )
                    ),
                    macLabel = "Studio"
                ),
                onSet = { _, _ -> },
                onExtend = {},
                onCustomTime = {}
            )
        }
    }

    @Test
    fun onBatteryItIsPausedAndPointsToTheMacsSetting() {
        show(MacKeepAwake.Power.Battery)
        compose.onNodeWithText("Keep awake is paused").assertExists()
        compose.onNodeWithText("On battery, so Studio can sleep while 2 agents are working.")
            .assertExists()
        compose.onNodeWithText("Turn on “On battery too” on the Mac to keep it awake. $lid")
            .assertExists()
        compose.onNodeWithText("2 agents working. Stays awake 5 min after the last one finishes.")
            .assertDoesNotExist()
    }

    @Test
    fun whileItHoldsItSaysWhatHolds() {
        show(MacKeepAwake.Power.Awake)
        compose.onNodeWithText("Keep awake is paused").assertDoesNotExist()
        compose.onNodeWithText("2 agents working. Stays awake 5 min after the last one finishes.")
            .assertExists()
    }
}
