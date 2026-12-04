package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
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
class SpeechDockTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private var state by mutableStateOf(SpeechState(mode = Mode.Speaking, following = true))

    private fun show() = compose.setContent {
        LpmTheme {
            Column(Modifier.fillMaxSize()) {
                Box(
                    Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .clickable { events += "conversation" }
                )
                SpeechDock(
                    state = state,
                    background = Color.White,
                    onTogglePause = {},
                    onOpen = {},
                    onRateChange = {},
                    onStop = {},
                    onFollow = {
                        events += "follow"
                        state = state.copy(following = true)
                    }
                )
            }
        }
    }

    @Test
    fun backToReadingFloatsOverTheConversationOnceTheReaderLeaves() {
        show()
        compose.onNodeWithText("Back to reading").assertDoesNotExist()

        state = state.copy(following = false)
        compose.onNodeWithText("Back to reading").assertIsDisplayed().performClick()

        assertEquals(listOf("follow"), events)
        compose.onNodeWithText("Back to reading").assertDoesNotExist()
    }
}
