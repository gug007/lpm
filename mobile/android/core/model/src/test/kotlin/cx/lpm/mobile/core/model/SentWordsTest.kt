package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SentWordsTest {
    private val photo = "/tmp/lpm-upload-ab/IMG_1.jpg"

    @Test
    fun `a picture is not part of what a prompt says`() {
        assertEquals("look at this", sentWords("look at this $photo"))
        assertEquals(
            "and",
            sentWords("'/tmp/lpm-upload-ab/My Shot.PNG' and\n\"C:\\\\Temp\\\\a b.png\"")
        )
        assertEquals("", sentWords("$photo $photo"))
        assertEquals(
            "rename logo.png in /tmp/notes.pdf",
            sentWords("rename logo.png in /tmp/notes.pdf")
        )
        assertEquals(sentWords("! npm test"), sentWords("!npm  test"))
    }

    @Test
    fun `a long prompt is known by its start, whatever pictures it carries`() {
        val start = ConversationItem.Kind.Prompt("Count the log: 10:00 sav…", 1)
        val long = ConversationItem("a", start, cut = true)
        assertTrue(long.says("$photo Count the log: 10:00 saved, 10:01 the end"))
        assertFalse(long.says("$photo Count the shops"))
    }
}
