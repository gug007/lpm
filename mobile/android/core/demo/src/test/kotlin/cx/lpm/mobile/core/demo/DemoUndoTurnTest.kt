package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

private const val CLAUDE = "demo-storefront-claude"

@OptIn(ExperimentalCoroutinesApi::class)
class DemoUndoTurnTest {
    private val edited = listOf(
        "lib/payments.ts",
        "components/CheckoutForm.tsx",
        "app/checkout/page.tsx",
        "README.md"
    )

    /** The sample run played out in the Claude tab, watched; its prompt as it ends. */
    private fun DemoHarness.sampleRun(): Dict {
        send("conversationWatch", "id" to CLAUDE, "project" to "storefront")
        send("sub", "id" to CLAUDE)
        advance(45.0)
        return server.world.conversations.getValue(CLAUDE).last { it["kind"] == "prompt" }
    }

    @Test
    fun aRunThatEditsFilesCanBeUndoneAndBroughtBack() = runTest {
        val demo = DemoHarness(this)
        val before = demo.changedPaths()
        val prompt = demo.sampleRun()
        val checkpoint = "cp-${prompt.string("id")}"
        assertEquals(checkpoint, prompt.string("checkpoint"))

        val turns = demo.exchange(0.4, "undoTurns", "terminalId" to CLAUDE, "reqId" to "r1")
            .single("undoTurns").dictList("turns")
        assertEquals(listOf(checkpoint), turns.map { it.string("id") })
        assertEquals(4, turns.single().int("files"))

        val plan = demo.exchange(0.4, "undoTurnPlan", "checkpoint" to checkpoint, "reqId" to "r2")
            .single("undoTurnPlan").sub("plan")
        assertEquals(true, plan.bool("applies"))
        assertEquals(true, plan.bool("covered"))
        assertEquals(4, plan.int("files"))

        val frames = demo.exchange(
            0.7,
            "undoTurn",
            "terminalId" to CLAUDE,
            "checkpoint" to checkpoint,
            "whole" to false,
            "reqId" to "r3"
        )
        val undo = frames.single("undoTurn")
        assertEquals(true, undo.bool("ok"))
        assertEquals("demo-undo-1", undo.string("undo"))
        val pushed = frames.single("conversation").dictList("items").single()
        assertEquals(prompt.string("id"), pushed.string("id"))
        assertFalse("checkpoint" in pushed)
        assertEquals(edited.toSet(), (pushed["undoneFiles"] as List<*>).toSet())
        val refused = demo.exchange(
            0.4,
            "undoTurnPlan",
            "checkpoint" to checkpoint,
            "reqId" to "r5"
        ).single("undoTurnPlan")
        assertEquals(
            "This turn's files are already back to how they were before it.",
            refused.string("error")
        )
        assertEquals(before - edited.toSet(), demo.changedPaths())
        assertEquals(
            emptyList<Dict>(),
            demo.exchange(0.4, "undoTurns", "terminalId" to CLAUDE, "reqId" to "r4")
                .single("undoTurns").dictList("turns")
        )

        val back = demo.exchange(
            0.7,
            "undoTurnRedo",
            "terminalId" to CLAUDE,
            "undo" to "demo-undo-1"
        )
        assertEquals(true, back.single("undoTurnRedo").bool("ok"))
        val restored = back.single("conversation").dictList("items").single()
        assertEquals(checkpoint, restored.string("checkpoint"))
        assertFalse("undoneFiles" in restored)
        assertEquals(before.toSet(), demo.changedPaths().toSet())

        val again = demo.exchange(
            0.7,
            "undoTurnRedo",
            "terminalId" to CLAUDE,
            "undo" to "demo-undo-1"
        )
            .single("undoTurnRedo")
        assertEquals(false, again.bool("ok"))
        assertEquals("lpm no longer keeps the files from before this turn.", again.string("error"))
    }

    @Test
    fun aTurnLpmDoesntKeepCantBeUndone() = runTest {
        val demo = DemoHarness(this)
        val plan = demo.exchange(0.4, "undoTurnPlan", "checkpoint" to "cp-nope", "reqId" to "r")
            .single("undoTurnPlan")
        assertEquals(false, plan.bool("ok"))
        assertNull(plan["plan"])
        val undo = demo.exchange(0.7, "undoTurn", "terminalId" to CLAUDE, "checkpoint" to "cp-nope")
            .single("undoTurn")
        assertEquals("lpm no longer keeps the files from before this turn.", undo.string("error"))
    }

    private fun DemoHarness.changedPaths(): List<String?> =
        exchange(0.3, "git", "project" to "storefront").single("git").dictList("files")
            .map { it.string("path") }
}
