package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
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
    fun `a failure is the last turn's alone`() {
        val failed = listOf(
            ConversationItem("p", Kind.Prompt("Go", 0)),
            ConversationItem("e", Kind.Notice("API Error: 529", ConversationNoticeKind.Error))
        )
        assertEquals("API Error: 529", ConversationNotices.failure(failed))
        assertNull(
            ConversationNotices.failure(failed + ConversationItem("q", Kind.Prompt(CARRY_ON, 0)))
        )
    }

    @Test
    fun `only a Codex turn that failed last has died`() {
        val prompt = ConversationItem("p", Kind.Prompt("p", 0))
        val error =
            ConversationItem("e", Kind.Notice("Usage limit", ConversationNoticeKind.Error))
        assertTrue(ConversationNotices.died(listOf(prompt, error), codex = true))
        assertFalse(ConversationNotices.died(listOf(prompt, error), codex = false))
        assertFalse(ConversationNotices.died(listOf(prompt, error, prompt), codex = true))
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
