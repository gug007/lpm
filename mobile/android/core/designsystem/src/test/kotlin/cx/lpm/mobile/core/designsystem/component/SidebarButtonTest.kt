package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SidebarButtonTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aHiddenSidebarsButtonComesBeforeBack() {
        var toggles = 0
        bar(SidebarToggle(hidden = true) { toggles++ })
        assertTrue(left("Show Sidebar") < left("Back"))
        compose.onNodeWithContentDescription("Show Sidebar").performClick()
        compose.runOnIdle { assertEquals(1, toggles) }
    }

    @Test
    fun aShownSidebarsButtonIsLastInItsBar() {
        bar(SidebarToggle(hidden = false) {})
        assertTrue(left("Hide Sidebar") > left("More"))
    }

    @Test
    fun withNoSidebarThereIsNoButton() {
        bar(null)
        compose.onNodeWithContentDescription("Show Sidebar").assertDoesNotExist()
        compose.onNodeWithContentDescription("Hide Sidebar").assertDoesNotExist()
    }

    @Test
    fun aSheetHasNoSidebarButton() {
        compose.setContent {
            LpmTheme {
                CompositionLocalProvider(LocalSidebarToggle provides SidebarToggle(true) {}) {
                    ModalSheet(onDismissRequest = {}) { LpmTopBar(title = "Settings") }
                }
            }
        }
        compose.onNodeWithText("Settings").assertIsDisplayed()
        compose.onNodeWithContentDescription("Show Sidebar").assertDoesNotExist()
    }

    private fun bar(sidebar: SidebarToggle?) = compose.setContent {
        LpmTheme {
            CompositionLocalProvider(LocalSidebarToggle provides sidebar) {
                LpmTopBar(
                    title = "Terminal 1",
                    modifier = Modifier.width(360.dp),
                    leading = {
                        GlassIconButton(
                            icon = painterResource(R.drawable.ic_arrow_back_ios_new),
                            contentDescription = "Back",
                            onClick = {}
                        )
                    },
                    trailing = {
                        GlassIconButton(
                            icon = painterResource(R.drawable.ic_sidebar),
                            contentDescription = "More",
                            onClick = {}
                        )
                    }
                )
            }
        }
    }

    private fun left(name: String) =
        compose.onNodeWithContentDescription(name).getUnclippedBoundsInRoot().left
}
