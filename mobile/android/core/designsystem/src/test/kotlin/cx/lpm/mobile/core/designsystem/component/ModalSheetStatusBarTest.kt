package cx.lpm.mobile.core.designsystem.component

import android.view.Window
import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.core.view.WindowCompat
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowDialog

/** The status bar's icons above a sheet stand out from the screen the sheet is over. */
@RunWith(RobolectricTestRunner::class)
class ModalSheetStatusBarTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private fun bars(window: Window) = WindowCompat.getInsetsController(window, window.decorView)

    private fun iconsAreDark(over: Boolean, darkApp: Boolean): Boolean {
        compose.runOnUiThread { bars(compose.activity.window).isAppearanceLightStatusBars = over }
        compose.setContent {
            LpmTheme(darkTheme = darkApp) {
                LpmTheme(darkTheme = !over) {
                    AppAppearance { ModalSheet(onDismissRequest = {}) { Text("Sheet") } }
                }
            }
        }
        compose.waitForIdle()
        return bars(ShadowDialog.getLatestDialog().window!!).isAppearanceLightStatusBars
    }

    @Test
    fun aLightSheetOverTheTerminalLeavesTheIconsLight() {
        assertEquals(false, iconsAreDark(over = false, darkApp = false))
    }

    @Test
    fun aLightSheetOverALightPageKeepsThemDark() {
        assertEquals(true, iconsAreDark(over = true, darkApp = false))
    }

    @Test
    fun aDarkSheetKeepsThemLight() {
        assertEquals(false, iconsAreDark(over = false, darkApp = true))
    }
}
