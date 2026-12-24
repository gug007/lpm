package cx.lpm.mobile.feature.terminal.composer

import org.junit.Assert.assertEquals
import org.junit.Test

/** The desktop's composerRemainder.test.ts. */
class ComposerRemainderTest {
    @Test
    fun `nothing is left when the box still holds what was sent`() {
        assertEquals("", unsentRemainder("fix the layout", "fix the layout"))
        assertEquals("", unsentRemainder("fix the layout ", "fix the layout"))
        assertEquals("", unsentRemainder("fix the layout", ""))
    }

    @Test
    fun `what was written after it stays`() {
        assertEquals("Then the header", unsentRemainder("fix this ", "fix this Then the header"))
        assertEquals("and that\n  too", unsentRemainder("fix this", "fix this\nand that\n  too"))
        assertEquals("a new one", unsentRemainder("", "a new one"))
    }

    @Test
    fun `a message changed anywhere else stays whole`() {
        assertEquals("fix the old layout", unsentRemainder("fix the layout", "fix the old layout"))
    }
}
