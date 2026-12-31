package cx.lpm.mobile.core.designsystem.component

import androidx.activity.ComponentActivity
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.test.espresso.Espresso
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What leaving a skill or an MCP server with changes in it asks, in iOS's words. */
@RunWith(RobolectricTestRunner::class)
class SaveGuardTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var edit by mutableStateOf<UnsavedEdit?>(UnsavedEdit("/fix-ticket", "skill", null))
    private var saving by mutableStateOf(false)
    private val events = mutableListOf<String>()

    private fun form() = compose.setContent {
        LpmTheme {
            val guard = rememberSaveGuard()
            Row {
                Text("Leave", Modifier.clickable(onClick = guard::leave))
                Text(
                    "Convert",
                    Modifier.clickable {
                        guard.before({ events += "save, convert" }, { events += "convert" })
                    }
                )
            }
            AsksToSave(guard, edit, saving, { events += "save" }, { events += "close" })
        }
    }

    private fun tap(text: String) {
        compose.onNodeWithText(text).performClick()
        compose.waitForIdle()
    }

    private fun shows(text: String) = compose.onNodeWithText(text).assertExists()

    private fun hides(text: String) = compose.onNodeWithText(text).assertDoesNotExist()

    @Test
    fun leavingAsksToSaveByName() {
        form()
        tap("Leave")
        shows("Save your changes to /fix-ticket?")
        shows("If you don't, they're lost.")
        tap("Cancel")
        hides("Save your changes to /fix-ticket?")
        assertTrue(events.isEmpty())
        tap("Leave")
        tap("Save")
        assertEquals(listOf("save"), events)
        tap("Leave")
        tap("Discard")
        assertEquals(listOf("save", "close"), events)
    }

    @Test
    fun aNewOneIsAskedAboutByWhatItIs() {
        edit = UnsavedEdit(null, "server", null)
        form()
        tap("Leave")
        shows("Save the new server?")
        shows("If you don't, it's lost.")
    }

    @Test
    fun oneThatCantBeSavedYetSaysWhy() {
        edit = UnsavedEdit("/fix-ticket", "skill", "Write the prompt.")
        form()
        tap("Leave")
        shows("Discard your changes to /fix-ticket?")
        shows("They can't be saved yet. Write the prompt.")
        hides("Save")
        edit = UnsavedEdit(null, "skill", "Give it a name.")
        shows("Discard the new skill?")
        shows("It can't be saved yet. Give it a name.")
        tap("Discard")
        assertEquals(listOf("close"), events)
    }

    @Test
    fun aReasonWithoutAFullStopGetsOne() {
        edit = UnsavedEdit("Run Tests", "action", "Say what Lint runs, or remove it")
        form()
        tap("Leave")
        shows("They can't be saved yet. Say what Lint runs, or remove it.")
    }

    @Test
    fun systemBackAsksAndBackAgainStays() {
        form()
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        shows("Save your changes to /fix-ticket?")
        Espresso.pressBack()
        compose.waitForIdle()
        hides("Save your changes to /fix-ticket?")
        assertTrue(events.isEmpty())
    }

    @Test
    fun goingOnToSomethingElseAsksToo() {
        form()
        tap("Convert")
        tap("Save")
        tap("Convert")
        tap("Discard")
        assertEquals(listOf("save, convert", "convert"), events)
    }

    @Test
    fun aFormThatIsSavingStaysAsItIs() {
        saving = true
        form()
        tap("Leave")
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        hides("Save your changes to /fix-ticket?")
        assertTrue(events.isEmpty())
    }

    @Test
    fun aFormWithNothingToLoseClosesAtOnce() {
        edit = null
        form()
        tap("Leave")
        assertEquals(listOf("close"), events)
    }

    @Test
    fun aSwipeOnTheSheetAsksAndTheSheetStays() {
        var gone = 0
        compose.setContent {
            LpmTheme {
                val guard = rememberSaveGuard()
                ModalSheet(
                    onDismissRequest = { gone++ },
                    dismissible = guard.free,
                    onDismissAttempt = guard::leave
                ) {
                    Text("Form", Modifier.fillMaxSize())
                    AsksToSave(guard, edit, saving, { events += "save" }, { events += "close" })
                }
            }
        }
        compose.waitForIdle()
        compose.onNodeWithText("Form").performTouchInput { swipeDown() }
        compose.waitForIdle()
        shows("Save your changes to /fix-ticket?")
        tap("Cancel")
        shows("Form")
        assertEquals(0, gone)
        edit = null
        compose.waitForIdle()
        compose.onNodeWithText("Form").performTouchInput { swipeDown() }
        compose.waitForIdle()
        assertEquals(1, gone)
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Test
    fun onlyAHeldSheetHearsOfASwipeAndTheAppCanStillCloseIt() {
        val hold = SheetHold()
        val hidden = SheetValue.Hidden
        assertTrue(hold.allows(hidden))
        var asked = 0
        hold.onAttempt = { asked++ }
        assertFalse(hold.allows(hidden))
        assertTrue(hold.allows(SheetValue.Expanded))
        assertEquals(1, asked)
        hold.leaving = true
        assertTrue(hold.allows(hidden))
        assertEquals(1, asked)
    }
}
