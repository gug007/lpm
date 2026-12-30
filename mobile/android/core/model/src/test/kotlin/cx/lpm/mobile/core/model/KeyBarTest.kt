package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** iOS KeyBarLayoutTests: the key bar as both apps save it, and ctrl's chords. */
class KeyBarTest {
    @Test
    fun `unset or unreadable is today's bar`() {
        assertEquals(KeyBarPrefs.DefaultKeys, KeyBarPrefs.keys(null))
        assertEquals(KeyBarPrefs.DefaultKeys, KeyBarPrefs.keys(""))
        assertEquals(KeyBarPrefs.DefaultKeys, KeyBarPrefs.keys("not json"))
        assertEquals(
            listOf(
                "esc", "tab", "shiftTab", "ctrlC", "return", "ctrlReturn",
                "up", "down", "left", "right"
            ),
            KeyBarPrefs.DefaultKeys.map { it.kind.id }
        )
        assertEquals(listOf("Yes", "No", "Continue"), KeyBarPrefs.replies(null))
    }

    @Test
    fun `saves only what differs from the default`() {
        assertNull(KeyBarPrefs.raw(KeyBarPrefs.DefaultKeys))
        assertNull(KeyBarPrefs.rawReplies(KeyBarPrefs.DefaultReplies))
        val keys = listOf(
            KeyBarKey.command("npm test", "tests"),
            KeyBarKey.builtIn(KeyBarKind.Ctrl),
            KeyBarKey.builtIn(KeyBarKind.Esc)
        )
        val raw = KeyBarPrefs.raw(keys)
        assertEquals(
            """[{"key":"command","label":"tests","text":"npm test"},{"key":"ctrl"},{"key":"esc"}]""",
            raw
        )
        assertEquals(keys, KeyBarPrefs.keys(raw))
        assertEquals("""["Run the tests"]""", KeyBarPrefs.rawReplies(listOf("Run the tests")))
    }

    @Test
    fun `an empty bar stays empty and unknown keys are skipped`() {
        assertEquals(emptyList<KeyBarKey>(), KeyBarPrefs.keys("[]"))
        assertEquals(emptyList<String>(), KeyBarPrefs.replies("[]"))
        assertEquals(
            listOf(KeyBarKey.builtIn(KeyBarKind.Esc)),
            KeyBarPrefs.keys("""[{"key":"f13"},{"key":"command"},{"key":"esc"},{"key":"esc"}]""")
        )
    }

    @Test
    fun `a command's cap is its label, else its text cut short`() {
        assertEquals("npm test", KeyBarKey.command("npm test").commandCap)
        assertEquals("tests", KeyBarKey.command("npm test", "tests").commandCap)
        assertEquals("a".repeat(23) + "…", KeyBarKey.command("a".repeat(30)).commandCap)
    }

    @Test
    fun `Control Return sends now only where that is understood`() {
        assertEquals("\u001b[13;5u", KeyBarKind.CtrlReturn.sequence)
        assertEquals("\u001b[13;5u", KeyChord.control("\r", sendsNow = true))
        assertEquals("\r", KeyChord.control("\r"))
        assertEquals("\u0003", KeyChord.control("c", sendsNow = true))
        assertTrue(KeyChord.takesControl("\r"))
    }

    @Test
    fun `control chords`() {
        assertEquals("\u0003", KeyChord.control("c"))
        assertEquals("\u0012", KeyChord.control("R"))
        assertEquals("\u001b", KeyChord.control("["))
        assertEquals("\u0000", KeyChord.control(" "))
        assertEquals("\u007f", KeyChord.control("?"))
        assertEquals("\u001b[1;5A", KeyChord.control("\u001b[A"))
        assertEquals("\t", KeyChord.control("\t"))
        assertEquals("1", KeyChord.control("1"))
        assertTrue(KeyChord.takesControl("x"))
        assertTrue(KeyChord.takesControl("\u001b[D"))
        assertFalse(KeyChord.takesControl("\u001b[I"))
        assertFalse(KeyChord.takesControl("ls"))
    }
}
