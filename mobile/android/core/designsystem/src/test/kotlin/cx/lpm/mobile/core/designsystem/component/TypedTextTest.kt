package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class TypedTextTest {
    @get:Rule
    val compose = createComposeRule()

    private fun at(text: String, cursor: Int = text.length) =
        TextFieldValue(text, TextRange(cursor))

    @Test
    fun anOlderCopyLeavesNewerKeysAndTheCursorAlone() {
        val typed = TypedText("")
        listOf("e", "ec", "ech").forEach { assertTrue(typed.type(at(it))) }
        typed.receive("e")
        assertEquals(at("ech"), typed.shown)
        assertTrue(typed.type(at("echo")))
        typed.receive("ec")
        typed.receive("echo")
        assertEquals(at("echo"), typed.shown)
        assertTrue(typed.settled)
    }

    @Test
    fun movingTheCursorIsNotTyping() {
        val typed = TypedText("echo")
        assertFalse(typed.type(at("echo", cursor = 2)))
        assertEquals(at("echo", cursor = 2), typed.shown)
    }

    @Test
    fun textFromElsewhereTakesTheFieldsPlace() {
        val typed = TypedText("")
        typed.type(at("draft"))
        typed.receive("loaded")
        assertEquals("loaded", typed.shown.text)
        assertTrue(typed.settled)
    }

    @Test
    fun aFormThatRewritesTheTextKeepsTheCursorAtItsEnd() {
        val typed = TypedText("")
        typed.type(at("a"))
        typed.type(at("ab"))
        typed.receive("A")
        typed.receive("AB")
        assertEquals(at("AB"), typed.shown)
    }

    @Test
    fun aFormThatTurnsAKeyDownHasTheLastWord() {
        var port by mutableStateOf("80")
        compose.setContent {
            LpmTheme {
                PlainTextField(port, { port = it.filter(Char::isDigit) }, placeholder = "Port")
            }
        }
        val field = compose.onNode(hasSetTextAction())
        field.performTextInput("x")
        compose.waitForIdle()
        field.assertTextContains("80")
        assertEquals("80", port)
    }

    @Test
    fun clearingTheFormClearsTheField() {
        var text by mutableStateOf("")
        compose.setContent {
            LpmTheme { PlainTextField(text, { text = it }, placeholder = "Message") }
        }
        val field = compose.onNode(hasSetTextAction())
        field.performTextInput("hello")
        compose.runOnIdle { text = "" }
        compose.waitForIdle()
        field.assertTextContains("")
    }
}
