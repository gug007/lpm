package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.conversation.ConversationAskEnd
import cx.lpm.mobile.feature.terminal.conversation.ConversationAskHeader
import cx.lpm.mobile.feature.terminal.conversation.ConversationDiffFile
import cx.lpm.mobile.feature.terminal.conversation.ConversationDiffHeader
import cx.lpm.mobile.feature.terminal.conversation.ConversationDiffTitle
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What a header leaves out on a phone, so its name or title isn't cut. */
@RunWith(RobolectricTestRunner::class)
class ConversationHeaderRoomTest {
    @get:Rule
    val compose = createComposeRule()

    private val since = System.currentTimeMillis() - 3_000

    private fun title(width: Dp) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationDiffTitle("a.ts", "src/", Modifier.width(width))
        }
    }

    @Test
    fun `a question's first line ends with its place, its wait and the terminal`() {
        var opened = 0
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationAskEnd(place = "1 of 2", since = since, onShowTerminal = { opened++ })
            }
        }
        compose.onNodeWithText("1 of 2").assertIsDisplayed()
        compose.onNodeWithContentDescription("Waiting").assertIsDisplayed()
        compose.onNodeWithContentDescription("Answer in Terminal").performClick()
        assertEquals(1, opened)
    }

    @Test
    fun `an agent that can't be read says who needs you`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationAskHeader(agent = "Claude", since = since, onShowTerminal = {})
            }
        }
        compose.onNodeWithText("Claude needs you").assertIsDisplayed()
        compose.onNodeWithText("· waiting ").assertIsDisplayed()
    }

    @Test
    fun `the folder shows with room beside the name`() {
        title(300.dp)
        compose.onNodeWithText("src/", useUnmergedTree = true).assertIsDisplayed()
    }

    @Test
    fun `and goes without it`() {
        title(50.dp)
        compose.onNodeWithText("a.ts", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("src/", useUnmergedTree = true).assertIsNotDisplayed()
    }

    @Test
    fun `Open is an icon beside Wrap`() {
        val opened = mutableListOf<String>()
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationDiffHeader(
                    ConversationDiffFile("/p/src/a.ts", "src/a.ts", 1, 1),
                    onOpenPath = { opened += it },
                    wraps = true
                )
            }
        }
        compose.onNodeWithText("Open").assertDoesNotExist()
        compose.onNodeWithContentDescription("Open").performClick()
        assertEquals(listOf("/p/src/a.ts"), opened)
    }
}
