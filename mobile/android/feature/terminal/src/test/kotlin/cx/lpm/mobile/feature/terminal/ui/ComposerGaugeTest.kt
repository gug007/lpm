package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Text
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.composer.ComposerLook
import cx.lpm.mobile.feature.terminal.composer.ComposerPill
import cx.lpm.mobile.feature.terminal.composer.ComposerUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The context gauge in the message box: beside the buttons, and clear of the text. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class ComposerGaugeTest {
    @get:Rule
    val compose = createComposeRule()

    private val input = TextFieldState()

    private fun show(reading: Boolean = true) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ComposerPill(
                input = input,
                state = ComposerUiState(),
                look = ComposerLook(Color.Black, Color.DarkGray, "Message"),
                focusRequester = remember { FocusRequester() },
                onFocusChanged = {},
                onSend = {},
                onHideKeyboard = {},
                plusMenu = {},
                sendButton = { Text("Send", Modifier.size(36.dp).testTag("send")) },
                dictationStrip = {},
                gauge = { ringOnly ->
                    if (reading) {
                        Text(
                            if (ringOnly) "ring" else "62%",
                            Modifier.size(if (ringOnly) 30.dp else 60.dp, 36.dp)
                        )
                    }
                }
            )
        }
    }

    private fun right(text: String) = compose.onNodeWithText(text).getUnclippedBoundsInRoot().right
    private fun left(text: String) = compose.onNodeWithText(text).getUnclippedBoundsInRoot().left
    private val field
        get() = compose.onNode(hasSetTextAction()).getUnclippedBoundsInRoot()

    @Test
    fun `the gauge sits against the button, and the message ends before it`() {
        show()
        assertEquals(right("62%"), compose.onNodeWithTag("send").getUnclippedBoundsInRoot().left)
        assertTrue(field.right <= left("62%"))
        input.setTextAndPlaceCursorAtEnd("Looks good")
        compose.waitForIdle()
        assertTrue(field.right <= left("ring"))
    }

    @Test
    fun `a long message gets the whole width, and the gauge its number back`() {
        show()
        input.setTextAndPlaceCursorAtEnd("Looks good\nShip it")
        compose.waitForIdle()
        assertTrue(field.right > left("62%"))
        assertTrue(field.bottom <= compose.onNodeWithText("62%").getUnclippedBoundsInRoot().top)
    }

    @Test
    fun `without a reading the message keeps its room`() {
        show(reading = false)
        val end = compose.onNodeWithTag("send").getUnclippedBoundsInRoot().left
        assertTrue(end - field.right < 10.dp)
    }
}
