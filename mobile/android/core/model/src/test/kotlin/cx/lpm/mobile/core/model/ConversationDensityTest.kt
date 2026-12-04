package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class ConversationDensityTest {
    @Test
    fun `reads what was saved, and compact for anything else`() {
        assertEquals(ConversationDensity.Comfortable, ConversationDensity.of("comfortable"))
        assertEquals(ConversationDensity.Compact, ConversationDensity.of("compact"))
        assertEquals(ConversationDensity.Compact, ConversationDensity.of(null))
        assertEquals(ConversationDensity.Compact, ConversationDensity.of(""))
        assertEquals(ConversationDensity.Compact, ConversationDensity.of("cozy"))
    }

    @Test
    fun `saves and labels each the desktop's way`() {
        val entries = ConversationDensity.entries
        assertEquals(listOf("comfortable", "compact"), entries.map { it.rawValue })
        assertEquals(listOf("Comfortable", "Compact"), entries.map { it.label })
    }
}
