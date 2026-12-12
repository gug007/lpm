package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationForkMark.Kind
import cx.lpm.mobile.core.model.ConversationItem.Kind as ItemKind
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's `forkMarks.test.ts`, on the phone's rows (iOS `ConversationForkMarkTests`). */
class ConversationForkMarkTest {
    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)
    private val now = today.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()

    private fun at(minutes: Int) = now + minutes * 60_000L

    private val chat = listOf(
        ConversationItem("p1", ItemKind.Prompt("p1", 0), at(-50)),
        ConversationItem("t1", ItemKind.Text("t1"), at(-49)),
        ConversationItem("p2", ItemKind.Prompt("p2", 0), at(-30)),
        ConversationItem("t2", ItemKind.Text("t2"), at(-29)),
        ConversationItem("p3", ItemKind.Prompt("p3", 0), at(-10)),
        ConversationItem("t3", ItemKind.Text("t3"), at(-9))
    )

    private fun ids(vararg forks: ConversationForkMark) =
        ConversationRow.rows(chat, zone = zone, today = today, forks = forks.toList()).map { it.id }

    @Test
    fun `a fork's mark goes before its first turn of its own`() {
        val from = ConversationForkMark("from", Kind.From, "Search", at(-20))
        assertEquals(listOf("p1", "t1", "p2", "t2", "fork:from", "p3", "t3"), ids(from))
    }

    @Test
    fun `the mark goes last while the fork has said nothing of its own`() {
        val from = ConversationForkMark("from", Kind.From, "Search", at(-5))
        assertEquals("fork:from", ids(from).last())
    }

    @Test
    fun `the original is marked after the turn the fork was cut at`() {
        val into = ConversationForkMark("t-2", Kind.Into, "Search · fork", at(-5), cut = "t1")
        assertEquals(listOf("p1", "t1", "fork:t-2", "p2", "t2", "p3", "t3"), ids(into))
    }

    @Test
    fun `a cut not read yet is left out`() {
        val into = ConversationForkMark("t-2", Kind.Into, "Search · fork", at(-40), cut = "gone")
        assertFalse("fork:t-2" in ids(into))
    }

    @Test
    fun `marks are read from the tab list`() {
        val o = Json.parseToJsonElement(
            """{"forks":[
                {"id":"from","kind":"from","label":"Claude","at":1000,"tab":"shop-1"},
                {"id":"shop-3","kind":"into","label":"Claude · fork","at":2000,"cut":"e-7","tab":"shop-3"},
                {"id":"x","kind":"sideways","label":"?","at":1}
            ]}"""
        ).jsonObject
        val marks = ConversationForkMark.list(o)
        assertEquals(listOf("from", "shop-3"), marks.map { it.id })
        assertEquals("shop-1", marks[0].tab)
        assertNull(marks[0].cut)
        assertEquals("e-7", marks[1].cut)
        assertEquals(2000L, marks[1].at)
    }
}
