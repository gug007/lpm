package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.composer.ComposerCallbacks
import cx.lpm.mobile.feature.terminal.composer.ComposerLook
import cx.lpm.mobile.feature.terminal.composer.ComposerUiState
import cx.lpm.mobile.feature.terminal.composer.MentionActions
import cx.lpm.mobile.feature.terminal.composer.TerminalComposer
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class ComposerShellUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val input = TextFieldState()
    private val focus = FocusRequester()

    private fun composer(cli: String, text: String) {
        input.edit { replace(0, length, text) }
        compose.setContent {
            LpmTheme(darkTheme = true) {
                TerminalComposer(
                    state = ComposerUiState(terminalCli = cli),
                    input = input,
                    look = ComposerLook(Color.Black, Color.White.copy(alpha = 0.08f), "Message"),
                    focusRequester = focus,
                    callbacks = ComposerCallbacks(
                        onFocusChanged = {},
                        onSend = {},
                        onHideKeyboard = {},
                        onKey = {},
                        onSwitchTab = {},
                        onCloseTab = {},
                        onRetryUpload = {},
                        onRemoveAttachment = {},
                        onCancelRewrite = {},
                        onPickSlash = {},
                        mentions = MentionActions({}, {}, {}, {}, {}, {}, {})
                    ),
                    plusMenu = {},
                    sendButton = {},
                    dictationStrip = {}
                )
            }
        }
    }

    @Test
    fun `a bang to an agent says it runs as a shell command, clear of the text`() {
        composer("claude", "!git status")
        val sign = compose.onNodeWithContentDescription("Shell command")
            .getUnclippedBoundsInRoot()
        val text = compose.onNodeWithText("!git status").getUnclippedBoundsInRoot()
        assertTrue("the sign sits at the field's end", sign.left > text.left + 100.dp)
        assertTrue("the text keeps clear of it", text.right <= sign.left)
    }

    @Test
    fun `the same message in a shell, or plain text to an agent, says nothing`() {
        composer("", "!git status")
        compose.onNodeWithContentDescription("Shell command").assertDoesNotExist()
        input.edit { replace(0, length, "git status") }
        compose.onNodeWithContentDescription("Shell command").assertDoesNotExist()
    }

    @Test
    fun `the sign follows the first character as it's typed`() {
        composer("codex", "ls")
        compose.onNodeWithContentDescription("Shell command").assertDoesNotExist()
        input.edit { replace(0, 0, "!") }
        compose.onNodeWithContentDescription("Shell command").assertExists()
    }
}
