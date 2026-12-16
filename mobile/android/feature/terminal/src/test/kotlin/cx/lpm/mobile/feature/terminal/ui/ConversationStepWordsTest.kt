package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.text.AnnotatedString
import cx.lpm.mobile.core.designsystem.theme.LpmColors
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.conversation.stepWords
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A step's words among the agent's own: all of it quieter than they are. */
@RunWith(RobolectricTestRunner::class)
class ConversationStepWordsTest {
    @get:Rule
    val compose = createComposeRule()

    private lateinit var colors: LpmColors

    private fun words(failed: Boolean = false): AnnotatedString {
        lateinit var words: AnnotatedString
        compose.setContent {
            LpmTheme(darkTheme = true) {
                colors = LpmTheme.colors
                words = stepWords("Ran", note = "exit 1", failed = failed, subject = "npm test")
            }
        }
        compose.waitForIdle()
        return words
    }

    private fun AnnotatedString.colorOf(part: String): Color =
        spanStyles.first { text.substring(it.start, it.end) == part }.item.color

    @Test
    fun `what the step was on is quieter than the agent's words`() {
        val words = words()
        assertEquals(colors.secondaryLabel, words.colorOf("npm test"))
        assertEquals(colors.secondaryLabel, words.colorOf("Ran"))
    }

    @Test
    fun `a failure still says so in red`() {
        val words = words(failed = true)
        assertEquals(colors.red, words.colorOf(" · exit 1"))
    }
}
