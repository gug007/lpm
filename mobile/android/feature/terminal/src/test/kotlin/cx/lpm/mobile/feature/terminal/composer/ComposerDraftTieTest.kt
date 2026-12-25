package cx.lpm.mobile.feature.terminal.composer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A prompt opened from a saved draft stays that draft (iOS `HistoryUndoTests`). */
class ComposerDraftTieTest {
    private val tab = ComposerTab(text = "Fix the cart badge", draft = "d1")

    @Test
    fun `an edited or reworded prompt is still the draft`() {
        assertEquals("d1", tab.saying("Fix the cart").draft)
        assertEquals("d1", tab.reworded("Repair the basket's counter").draft)
    }

    @Test
    fun `a cleared or written over prompt is no draft any more`() {
        for (other in listOf("", " ", "F", "Run the tests again and push")) {
            assertNull(other, tab.saying(other).draft)
        }
    }

    @Test
    fun `an edit is not another prompt`() {
        assertFalse(writtenOver("Fix the cart badge", "Fix the cart"))
        assertFalse(writtenOver("Fix the cart badge", "Fix the basket badge"))
        assertFalse(writtenOver("Fix the cart badge", "Please fix the cart badge"))
        assertFalse(writtenOver("commit", "commi"))
        assertFalse(writtenOver("ab", "a"))
        assertFalse(writtenOver("", "Fix"))
        assertTrue(writtenOver("Fix the cart badge", "Find out why the build is red"))
        assertTrue(writtenOver("Fix the cart badge", "F"))
    }
}
