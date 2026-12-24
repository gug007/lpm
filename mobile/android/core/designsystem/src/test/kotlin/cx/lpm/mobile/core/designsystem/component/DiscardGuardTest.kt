package cx.lpm.mobile.core.designsystem.component

import androidx.activity.ComponentActivity
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.espresso.Espresso
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class DiscardGuardTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var unsaved by mutableStateOf(true)
    private var saving by mutableStateOf(false)
    private var closed = 0

    private fun form() = compose.setContent {
        LpmTheme {
            val guard = rememberDiscardGuard(unsaved, saving, onBack = { closed++ })
            Text("Cancel", Modifier.clickable { guard { closed++ } })
        }
    }

    private fun back() {
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
    }

    @Test
    fun cancelAsksBeforeChangesGo() {
        form()
        compose.onNodeWithText("Cancel").performClick()
        compose.onNodeWithText("Discard changes?").assertExists()
        // Keep Editing is a tap outside or Back, as in every confirmation dialog.
        Espresso.pressBack()
        compose.waitForIdle()
        compose.onNodeWithText("Discard changes?").assertDoesNotExist()
        assertEquals(0, closed)
        compose.onNodeWithText("Cancel").performClick()
        compose.onNodeWithText("Discard").performClick()
        compose.waitForIdle()
        assertEquals(1, closed)
    }

    @Test
    fun backAsksToo() {
        form()
        back()
        assertEquals(0, closed)
        compose.onNodeWithText("Discard").performClick()
        compose.waitForIdle()
        assertEquals(1, closed)
    }

    @Test
    fun aFormThatIsSavingStaysOpen() {
        saving = true
        form()
        back()
        compose.onNodeWithText("Discard changes?").assertDoesNotExist()
        assertEquals(0, closed)
    }

    @Test
    fun aFormWithNothingToLoseClosesAtOnce() {
        unsaved = false
        form()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(1, closed)
    }
}
