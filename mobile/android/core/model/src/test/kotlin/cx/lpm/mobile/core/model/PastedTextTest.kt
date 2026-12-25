package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PastedTextTest {
    @Test
    fun `only more than a letter at once is pasted`() {
        assertEquals("A=1", pastedText("", "A=1"))
        assertEquals("xy", pastedText("AB", "AxyB"))
        // Pasted over the text that was there.
        assertEquals("git", pastedText("a long address", "git"))
        assertNull(pastedText("AB", "ABC"))
        assertNull(pastedText("ABC", "A"))
        assertNull(pastedText("ABC", "X"))
        assertNull(pastedText("ABC", "ABC"))
    }
}
