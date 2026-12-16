package cx.lpm.mobile.core.ui.diff

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The words on the line where a diff leaves lines out, the same as on iOS. */
@RunWith(RobolectricTestRunner::class)
class HunkSeparatorTest {
    @get:Rule
    val compose = createComposeRule()

    private var opened = 0

    @Test
    fun `an open gap says what a tap shows`() {
        val gap = mutableStateOf(DiffGap(DiffGap.Place.Above, 2, 1))
        compose.setContent { LpmTheme { HunkSeparator(gap.value, onOpen = { opened += 1 }) } }
        compose.onNodeWithText("Show 2 lines above").assertHasClickAction().performClick()
        assertEquals(1, opened)
        for ((next, words) in listOf(
            DiffGap(DiffGap.Place.Above, 1, 1) to "Show 1 line above",
            DiffGap(DiffGap.Place.Above, 90, 1) to "Show 20 of 90 lines above",
            DiffGap(DiffGap.Place.Between, 12, 1) to "Show 12 hidden lines",
            DiffGap(DiffGap.Place.Between, 90, 1) to "Show 40 of 90 hidden lines",
            DiffGap(DiffGap.Place.Below, 3, 1) to "Show 3 lines below",
            DiffGap(DiffGap.Place.Below, 90, 1) to "Show 20 of 90 lines below",
            DiffGap(DiffGap.Place.Below, null, 1) to "Show lines below"
        )) {
            gap.value = next
            compose.onNodeWithText(words).assertExists()
        }
    }

    @Test
    fun `a gap that can't open only counts`() {
        compose.setContent {
            LpmTheme { HunkSeparator(DiffGap(DiffGap.Place.Between, 12, 1), context = "func a()") }
        }
        compose.onNodeWithText("12 hidden lines").assertHasNoClickAction()
        compose.onNodeWithText("func a()").assertExists()
    }

    @Test
    fun `lines that didn't come can be asked for again`() {
        compose.setContent {
            LpmTheme {
                HunkSeparator(
                    DiffGap(DiffGap.Place.Between, 12, 1),
                    failed = true,
                    onOpen = { opened += 1 }
                )
            }
        }
        compose.onNodeWithText("Couldn't get these lines. Tap to try again.").performClick()
        assertEquals(1, opened)
    }
}
