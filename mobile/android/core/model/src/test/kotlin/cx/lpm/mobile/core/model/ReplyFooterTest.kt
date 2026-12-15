package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's conversation/replyFooter.test.ts. */
class ReplyFooterTest {
    @Test
    fun `shows everything but tokens and cost by default`() {
        val footer = ReplyFooter()
        assertEquals(
            listOf(ReplyFooterItem.PIN, ReplyFooterItem.TOKENS, ReplyFooterItem.COST),
            ReplyFooterItem.entries.filter { !footer.shows(it) }
        )
        assertTrue(footer.isDefault)
        assertEquals("", footer.raw)
    }

    @Test
    fun `keeps only known items that differ from their default`() {
        val footer = ReplyFooter.of("""{"copy":true,"tokens":true,"time":false,"share":false}""")
        assertEquals("""{"time":false,"tokens":true}""", footer.raw)
        assertTrue(ReplyFooter.of("not json").isDefault)
    }

    @Test
    fun `drops a choice turned back to its default`() {
        val off = ReplyFooter().with(ReplyFooterItem.MODEL, shown = false)
        assertFalse(off.shows(ReplyFooterItem.MODEL))
        assertEquals("""{"model":false}""", off.raw)
        assertTrue(off.with(ReplyFooterItem.MODEL, shown = true).isDefault)
    }

    @Test
    fun `tags each detail with its item`() {
        val turn = ConversationTurnStats.parse(
            Json.parseToJsonElement("""{"model":"claude-opus-5-5","effort":"xhigh"}""").jsonObject
        )
        assertEquals(
            listOf(ReplyFooterItem.MODEL, ReplyFooterItem.EFFORT),
            ConversationReplyMeta(turn, null).tagged("claude") { "" }.map { it.item }
        )
    }

    @Test
    fun `says the time worked and the files changed first`() {
        val edit = ConversationItem(
            "e",
            ConversationItem.Kind.Tool(
                ConversationTool(
                    "edit", "Edited", "", false, "/a/session.ts", 3, null, "",
                    ConversationTool.State.Done
                )
            )
        )
        val changes = ConversationChanges.of(listOf(edit), least = 1)
        val turn = ConversationTurnStats.parse(
            Json.parseToJsonElement("""{"model":"claude-opus-5-5"}""").jsonObject
        )
        val meta = ConversationReplyMeta(turn, null, worked = 134.0, changes = changes)
        assertEquals(
            listOf("Worked 2m 14s", "1 file", "Opus 5.5"),
            meta.tagged("claude") { "" }.map { it.text }
        )
        assertEquals(
            listOf(ReplyFooterItem.WORKED, ReplyFooterItem.FILES, ReplyFooterItem.MODEL),
            meta.tagged("claude") { "" }.map { it.item }
        )
    }
}
