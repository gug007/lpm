package cx.lpm.mobile.core.ui

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What a card says when its terminal has no room for the whole question. */
@RunWith(RobolectricTestRunner::class)
class AgentAskFoldedTest {
    @get:Rule
    val compose = createComposeRule()

    private fun says(folded: Int, unlisted: Int, text: String) {
        val dialog = AgentDialog(
            "a-1",
            "Which one?",
            emptyList(),
            emptyList(),
            folded = folded,
            unlisted = unlisted
        )
        compose.setContent { LpmTheme { AgentAskFolded(dialog) } }
        compose.mainClock.advanceTimeBy(2_000)
        compose.onNodeWithText(text).assertExists()
    }

    @Test
    fun saysHowManyAnswersAreMissing() =
        says(folded = 0, unlisted = 3, "3 more answers are in the terminal.")

    @Test
    fun saysBothWhenTheStartIsCutToo() = says(
        folded = 2,
        unlisted = 1,
        "The start is cut off: 2 more lines above. 1 more answer is in the terminal."
    )
}
