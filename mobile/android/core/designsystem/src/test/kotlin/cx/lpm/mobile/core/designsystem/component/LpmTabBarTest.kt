package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class LpmTabBarTest {
    @get:Rule
    val compose = createComposeRule()

    private var picked by mutableStateOf("Projects")

    private fun show(vararg titles: String) = compose.setContent {
        LpmTheme {
            LpmTabBar(
                tabs = titles.map { title ->
                    LpmTab(title, painterResource(R.drawable.ic_folder), picked == title) {
                        picked = title
                    }
                }
            )
        }
    }

    @Test
    fun aTapPicksATab() {
        show("Projects", "Automations")
        compose.onNodeWithContentDescription("Projects").assertIsSelected()
        compose.onNodeWithContentDescription("Automations").assertIsNotSelected().performClick()
        compose.onNodeWithContentDescription("Automations").assertIsSelected()
        compose.onNodeWithContentDescription("Projects").assertIsNotSelected()
    }

    @Test
    fun theNamesAreOnlySpoken() {
        show("Projects", "Automations")
        compose.onNodeWithText("Projects").assertDoesNotExist()
        compose.onNodeWithText("Automations").assertDoesNotExist()
    }
}
