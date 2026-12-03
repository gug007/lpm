package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationNoticesTest {
    @Test
    fun `a notice is read by its kind or its words from an older Mac`() {
        assertEquals(
            ConversationNoticeKind.Error,
            ConversationNoticeKind.of("error", "API Error: 529")
        )
        assertEquals(
            ConversationNoticeKind.Interrupted,
            ConversationNoticeKind.of(null, "Interrupted")
        )
        assertNull(ConversationNoticeKind.of(null, "Something else"))
    }

    @Test
    fun `a stopped turn is timed from its prompt`() {
        val items = listOf(
            ConversationItem("p", Kind.Prompt("p", 0), 1_000),
            ConversationItem(
                "n",
                Kind.Notice("Interrupted", ConversationNoticeKind.Interrupted),
                65_000
            ),
            ConversationItem("e", Kind.Notice("API Error", ConversationNoticeKind.Error), 70_000)
        )
        assertEquals(mapOf("n" to 64), ConversationNotices.stoppedAfter(items))
    }

    @Test
    fun `only the newest compaction is the one the meter goes on`() {
        fun compacted(id: String) =
            ConversationItem(id, Kind.Notice("Compacted", ConversationNoticeKind.Compacted))
        val prompt = ConversationItem("p", Kind.Prompt("p", 0))
        assertEquals(
            "c2",
            ConversationNotices.lastCompacted(listOf(compacted("c1"), prompt, compacted("c2")))
        )
        assertNull(ConversationNotices.lastCompacted(listOf(prompt)))
    }
}
