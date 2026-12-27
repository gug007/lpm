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

    private fun ask(place: String?) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationAskHeader(
                agent = "Claude",
                asking = true,
                since = System.currentTimeMillis() - 3_000,
                onShowTerminal = {},
                place = place
            )
        }
    }

    private fun title(width: Dp) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationDiffTitle("a.ts", "src/", Modifier.width(width))
        }
    }

    @Test
    fun `the wait drops its word beside the place, and is still spoken`() {
        ask("1 of 2")
        compose.onNodeWithText("· 1 of 2").assertIsDisplayed()
        compose.onNodeWithText("· waiting ").assertDoesNotExist()
        compose.onNodeWithContentDescription("· waiting ").assertIsDisplayed()
    }

    @Test
    fun `alone it says it waits`() {
        ask(null)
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
