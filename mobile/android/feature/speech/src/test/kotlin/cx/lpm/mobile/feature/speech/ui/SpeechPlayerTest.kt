package cx.lpm.mobile.feature.speech.ui

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.data.SpeechState
import cx.lpm.mobile.feature.speech.data.SpeechState.Mode
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class SpeechPlayerTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(state: SpeechState) = compose.setContent {
        LpmTheme {
            SpeechPlayer(
                state = state,
                onTogglePause = { events += "toggle" },
                onSkip = { events += "skip $it" },
                onSeek = { events += "seek $it" },
                onRateChange = { events += "rate $it" }
            )
        }
    }

    @Test
    fun theVoiceSkipsBySentenceAndShowsWhatItsSaying() {
        show(
            SpeechState(
                mode = Mode.Speaking,
                title = "Nightly tests",
                subtitle = "storefront",
                elapsed = 65.0,
                progress = 0.42,
                nowSaying = "All tests passed.",
                segmentStarts = listOf(0.0, 0.4)
            )
        )

        compose.onNodeWithText("Nightly tests").assertIsDisplayed()
        compose.onNodeWithText("storefront").assertIsDisplayed()
        compose.onNodeWithText("Now reading").assertIsDisplayed()
        compose.onNodeWithText("All tests passed.").assertIsDisplayed()
        compose.onNodeWithText("1:05").assertIsDisplayed()
        compose.onNodeWithText("42%").assertIsDisplayed()
        compose.onNodeWithContentDescription("Previous sentence").performClick()
        compose.onNodeWithContentDescription("Next sentence").performClick()
        compose.onNodeWithContentDescription("Pause").performClick()
        compose.onNodeWithText("2x").performClick()
        assertEquals(listOf("skip -1", "skip 1", "toggle", "rate 2.0"), events)
    }

    @Test
    fun aClipSkipsBySecondsAndCountsDown() {
        show(SpeechState(mode = Mode.Paused, elapsed = 10.0, duration = 75.0, progress = 0.13))

        compose.onNodeWithText("0:10").assertIsDisplayed()
        compose.onNodeWithText("-1:05").assertIsDisplayed()
        compose.onNodeWithContentDescription("Back 15 seconds").assertIsDisplayed()
        compose.onNodeWithContentDescription("Forward 15 seconds").performClick()
        compose.onNodeWithContentDescription("Play").performClick()
        compose.onNodeWithContentDescription("Playback position").assertIsDisplayed()
        assertEquals(listOf("skip 1", "toggle"), events)
    }

    @Test
    fun whileTheMacRendersTheSkipsWait() {
        show(SpeechState(mode = Mode.Speaking, isLoading = true))

        compose.onNodeWithText("Preparing audio…").assertIsDisplayed()
        compose.onNodeWithContentDescription("Previous sentence").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Next sentence").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Pause").assertIsNotEnabled()
    }
}
