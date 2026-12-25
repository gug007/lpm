package cx.lpm.mobile.feature.speech.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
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
class SpeechBarTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(state: SpeechState) = compose.setContent {
        var current by remember { mutableStateOf(state) }
        LpmTheme {
            SpeechBar(
                state = current,
                onTogglePause = {
                    events += "toggle"
                    val next = if (current.mode == Mode.Paused) Mode.Speaking else Mode.Paused
                    current = current.copy(mode = next)
                },
                onOpen = { events += "open" },
                onRateChange = {
                    events += "rate $it"
                    current = current.copy(rate = it)
                },
                onStop = { events += "stop" }
            )
        }
    }

    /** What the middle of the player says, as one control: the title and where the voice is. */
    private fun place(said: String) =
        SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, said)

    @Test
    fun theVoiceSaysWhichSentenceItIsOn() {
        show(
            SpeechState(
                mode = Mode.Speaking,
                title = "Nightly tests",
                segment = 2,
                segmentCount = 7
            )
        )

        compose.onNodeWithContentDescription(
            "Open player"
        ).assert(place("Nightly tests, Sentence 3 of 7"))
        compose.onNodeWithContentDescription("Pause").performClick()
        compose.onNodeWithContentDescription("Play").performClick()
        compose.onNodeWithContentDescription("Open player").performClick()
        compose.onNodeWithContentDescription("Stop reading").performClick()
        assertEquals(listOf("toggle", "toggle", "open", "stop"), events)
    }

    @Test
    fun aClipSaysTheTimeThroughIt() {
        show(
            SpeechState(
                mode = Mode.Speaking,
                title = "Nightly tests",
                subtitle = "shop",
                elapsed = 11.0,
                duration = 56.0
            )
        )

        compose.onNodeWithContentDescription(
            "Open player"
        ).assert(place("Nightly tests, shop · 0:11 / 0:56"))
    }

    @Test
    fun whileTheMacRendersThePlayerSaysSoAndOnlyStopWorks() {
        show(SpeechState(mode = Mode.Speaking, isLoading = true))

        compose.onNodeWithContentDescription(
            "Open player"
        ).assert(place("Read aloud, Preparing audio…"))
        compose.onNodeWithContentDescription("Pause").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Stop reading").performClick()
        assertEquals(listOf("stop"), events)
    }

    @Test
    fun theSpeedMenuListsTheSpeeds() {
        show(SpeechState(mode = Mode.Speaking))

        compose.onNodeWithContentDescription("Speed").performClick()
        compose.onNodeWithText("1.5x").performClick()
        assertEquals(listOf("rate 1.5"), events)
        compose.onNodeWithContentDescription("Speed")
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "1.5x"))
    }
}
