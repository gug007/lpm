package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class ConversationViewModeTest {
    @Test
    fun `is normal unless another was picked`() {
        assertEquals(ConversationViewMode.Normal, ConversationViewMode.of(null))
        assertEquals(ConversationViewMode.Normal, ConversationViewMode.of("everything"))
        assertEquals(ConversationViewMode.Focus, ConversationViewMode.of("focus"))
        assertEquals(ConversationViewMode.Detailed, ConversationViewMode.of("detailed"))
        assertEquals(
            listOf("focus", "normal", "detailed"),
            ConversationViewMode.entries.map { it.rawValue }
        )
    }
}
