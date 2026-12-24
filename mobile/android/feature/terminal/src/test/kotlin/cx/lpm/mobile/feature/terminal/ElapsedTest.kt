package cx.lpm.mobile.feature.terminal

import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ElapsedTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aTurnThatEndedReadsHowLongItTookHoweverLateTheNews() {
        val since = System.currentTimeMillis() - 135_000
        var until by mutableStateOf<Long?>(null)
        compose.setContent { LpmTheme { Text(elapsed(since, until)) } }
        compose.onNodeWithText("2m", substring = true).assertIsDisplayed()

        until = since + 2_000
        compose.onNodeWithText("2s").assertIsDisplayed()
    }
}
