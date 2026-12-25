package cx.lpm.mobile.feature.files.preview

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class FilePreviewActionBarTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun copyPathSaysItCopiedForAMoment() {
        var copies = 0
        compose.setContent {
            LpmTheme {
                FilePreviewActionBar(onMention = null, onDiff = null, onCopyPath = { copies++ })
            }
        }
        compose.mainClock.autoAdvance = false
        compose.onNodeWithText("Copy Path").performClick()
        compose.mainClock.advanceTimeBy(500)
        compose.onNodeWithText("Copied").assertExists()
        assertEquals(1, copies)
        compose.mainClock.advanceTimeBy(1_500)
        compose.onNodeWithText("Copy Path").assertExists()
    }
}
