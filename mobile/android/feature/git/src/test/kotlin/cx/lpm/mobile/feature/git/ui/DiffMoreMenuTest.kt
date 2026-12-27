package cx.lpm.mobile.feature.git.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class DiffMoreMenuTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun `hide whitespace says when it is on and turns over at a tap`() {
        var hides by mutableStateOf(false)
        compose.setContent { LpmTheme { DiffMoreMenu(hides) { hides = !hides } } }
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Hide Whitespace")
            .assert(SemanticsMatcher.keyNotDefined(SemanticsProperties.StateDescription))
            .performClick()
        assertEquals(true, hides)
        compose.waitForIdle()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Hide Whitespace")
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Selected"))
    }
}
