package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HistorySearchTest {
    @Test
    fun `a search takes words and quoted phrases`() {
        assertEquals(listOf("webhook", "retry"), HistorySearch.terms("  webhook  retry "))
        assertEquals(listOf("rate limits", "page"), HistorySearch.terms("“rate limits” page"))
        assertEquals("one being typed", listOf("rate lim"), HistorySearch.terms("\"rate lim"))
        assertEquals("one in a word", listOf("5\""), HistorySearch.terms("\"\" 5\""))
    }

    @Test
    fun `every word has to be in one of the fields`() {
        assertTrue(HistorySearch.matches("shop RETRY", listOf("Retry it", "shop")))
        assertTrue(HistorySearch.matches("", listOf("Retry it")))
        assertFalse(HistorySearch.matches("\"it retry\"", listOf("Retry it", "shop")))
    }
}
