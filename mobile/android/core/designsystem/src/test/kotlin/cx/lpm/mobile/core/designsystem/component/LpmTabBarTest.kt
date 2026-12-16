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

    private fun show(vararg counts: Pair<String, Int>) = compose.setContent {
        LpmTheme {
            LpmTabBar {
                counts.forEach { (title, count) ->
                    LpmTabBarItem(
                        title = title,
                        icon = painterResource(R.drawable.ic_folder),
                        selected = picked == title,
                        onClick = { picked = title },
                        count = count
                    )
                }
            }
        }
    }

    @Test
    fun aTapPicksATab() {
        show("Projects" to 0, "Automations" to 2)
        compose.onNodeWithText("Projects").assertIsSelected()
        compose.onNodeWithText("Automations").assertIsNotSelected().performClick()
        compose.onNodeWithText("Automations").assertIsSelected()
        compose.onNodeWithText("Projects").assertIsNotSelected()
    }

    @Test
    fun onlyTabsWithSomethingWaitingSayHowMuch() {
        show("Projects" to 0, "Automations" to 1, "To-dos" to 7)
        compose.onNodeWithContentDescription("1 item").assertExists()
        compose.onNodeWithContentDescription("7 items").assertExists()
        compose.onNodeWithContentDescription("0 items").assertDoesNotExist()
    }
}
