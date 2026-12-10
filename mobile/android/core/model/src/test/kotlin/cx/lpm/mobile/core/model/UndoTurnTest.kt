package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Undoing a turn: the desktop's undoTurn.test.ts and turnEnd cases (iOS UndoTurnTests). */
class UndoTurnTest {
    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)

    private fun prompt(id: String, text: String = id, checkpoint: String? = null) =
        ConversationItem(id, Kind.Prompt(text, 0), checkpoint = checkpoint)

    private fun edit(id: String, path: String = "$id.ts") = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "edit", "Edited", "", false, path, 1, null, "",
                ConversationTool.State.Done
            )
        )
    )

    private fun text(id: String) = ConversationItem(id, Kind.Text(id), 1_000)

    private fun rows(items: List<ConversationItem>) =
        ConversationRow.rows(items, false, zone, today, null)

    @Test
    fun `quotes a prompt by its first line, cut at sixty`() {
        assertEquals("Fix the login", TurnUndo.firstLine("  Fix the login\nand the signup  "))
        val long = "a".repeat(58) + " bcdef"
        assertEquals("a".repeat(58) + "…", TurnUndo.firstLine(long))
        assertEquals(60, TurnUndo.firstLine("x".repeat(80)).length)
        assertEquals("x".repeat(60), TurnUndo.firstLine("x".repeat(60)))
    }

    @Test
    fun `offers an undo only for a prompt lpm saved the files before`() {
        assertEquals(TurnUndo("cp-p", "Fix it"), TurnUndo.of(prompt("p", "Fix it\nnow", "cp-p")))
        assertNull(TurnUndo.of(prompt("p")))
        assertNull(TurnUndo.of(text("t")))
        assertNull(TurnUndo.of(null))
    }

    @Test
    fun `reads a prompt's checkpoint, and none when it's empty`() {
        fun item(json: String) = ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)
        assertEquals(
            "cp-1",
            item("""{"id":"a","kind":"prompt","text":"x","checkpoint":"cp-1"}""")?.checkpoint
        )
        assertNull(item("""{"id":"a","kind":"prompt","text":"x","checkpoint":""}""")?.checkpoint)
        assertNull(item("""{"id":"a","kind":"prompt","text":"x"}""")?.checkpoint)
    }

    @Test
    fun `reads a plan, missing fields as the Mac leaves them`() {
        fun plan(json: String) = UndoPlan.parse(Json.parseToJsonElement(json).jsonObject)
        assertEquals(
            UndoPlan(3, applies = true, later = 2, headMoved = true, others = true, covered = true),
            plan(
                """{"files":3,"applies":true,"later":2,"headMoved":true,"others":true,""" +
                    """"covered":true}"""
            )
        )
        assertEquals(
            UndoPlan(
                0,
                applies = false,
                later = 0,
                headMoved = false,
                others = false,
                covered = false
            ),
            plan("{}")
        )
        val turn = TurnCheckpoint.parse(
            Json.parseToJsonElement("""{"id":"cp","at":5}""").jsonObject
        )
        assertEquals(TurnCheckpoint("cp", 5, null), turn)
    }

    @Test
    fun `a finished turn's reply carries its undo`() {
        val rows = rows(listOf(prompt("p", checkpoint = "cp-p"), edit("a"), text("t")))
        assertEquals(TurnUndo("cp-p", "p"), (rows.last() as ConversationRow.Reply).meta?.undo)
        val none = rows(listOf(prompt("p"), edit("a"), text("t")))
        assertNull((none.last() as ConversationRow.Reply).meta?.undo)
    }

    @Test
    fun `a turn with no reply ends with its undo, even with nothing else to say`() {
        val rows = rows(listOf(prompt("p", checkpoint = "cp-p"), edit("a")))
        val end = (rows.last() as ConversationRow.TurnEnd).end
        assertEquals(TurnUndo("cp-p", "p"), end.undo)
        assertNull(end.changes)
        assertTrue(rows(listOf(prompt("p"), edit("a"))).none { it is ConversationRow.TurnEnd })
    }

    @Test
    fun `a rewind names the files edited since and the prompt's checkpoint`() {
        val items = listOf(
            prompt("p", checkpoint = "cp-p"),
            edit("a", "src/a.ts"),
            edit("b", "src/b.ts"),
            edit("c", "src/a.ts"),
            text("t")
        )
        val plan = ConversationRewind.plan(items, "p")!!
        assertEquals(listOf("src/a.ts", "src/b.ts"), plan.paths)
        assertEquals(2, plan.changed)
        assertEquals("cp-p", plan.checkpoint)
        assertNull(ConversationRewind.plan(listOf(prompt("p"), edit("a")), "p")!!.checkpoint)
    }

    @Test
    fun `a toast that offers Undo stays ten seconds`() {
        val undone = TurnToast(1, "t", TurnToast.Says.Undone, undo = "u")
        assertEquals(10_000L, undone.visibleForMs)
        assertEquals(6_000L, TurnToast(2, "t", TurnToast.Says.FilesBack).visibleForMs)
    }
}
