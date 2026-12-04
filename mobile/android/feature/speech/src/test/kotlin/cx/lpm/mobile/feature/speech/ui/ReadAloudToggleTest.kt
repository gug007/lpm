package cx.lpm.mobile.feature.speech.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.component.ReadingMode
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ReadAloudToggleTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aMessageNotBeingReadOffersReadAloud() {
        var taps = 0
        compose.setContent { LpmTheme { ReadAloudToggle(mode = null, onClick = { taps++ }) } }
        compose.onNodeWithContentDescription("Read aloud").performClick()
        assertEquals(1, taps)
    }

    @Test
    fun aMessageBeingReadSaysHowItGoesAndStopsOnATap() {
        var taps = 0
        compose.setContent {
            LpmTheme { ReadAloudToggle(mode = ReadingMode.Speaking, onClick = { taps++ }) }
        }
        compose.onNodeWithContentDescription("Stop reading").assertIsDisplayed().performClick()
        compose.onNodeWithText("Reading", useUnmergedTree = true).assertIsDisplayed()
        assertEquals(1, taps)
    }

    @Test
    fun thePillSaysWhenItsPreparingOrPaused() {
        var mode by mutableStateOf(ReadingMode.Preparing)
        compose.setContent { LpmTheme { ReadAloudToggle(mode = mode, onClick = {}) } }
        compose.onNodeWithText("Preparing", useUnmergedTree = true).assertIsDisplayed()
        mode = ReadingMode.Paused
        compose.onNodeWithText("Paused", useUnmergedTree = true).assertIsDisplayed()
    }
}
