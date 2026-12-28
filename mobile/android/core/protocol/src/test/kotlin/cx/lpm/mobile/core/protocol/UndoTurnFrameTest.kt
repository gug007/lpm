package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.UndoFile
import cx.lpm.mobile.core.model.UndoPlan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UndoTurnFrameTest {
    @Test
    fun requests() {
        assertFrame(
            """{"t":"undoTurns","terminalId":"t-1","reqId":"r"}""",
            Wire.undoTurns("t-1", "r")
        )
        assertFrame(
            """{"t":"undoTurnPlan","checkpoint":"cp-1","reqId":"r"}""",
            Wire.undoTurnPlan("cp-1", "r")
        )
        assertFrame(
            """{"t":"undoTurnPlan","checkpoint":"cp-1","paths":["a.ts","b.ts"],"reqId":"r"}""",
            Wire.undoTurnPlan("cp-1", "r", listOf("a.ts", "b.ts"))
        )
        assertFrame(
            """{"t":"undoTurnPlan","checkpoint":"cp-1","since":true,"reqId":"r"}""",
            Wire.undoTurnPlan("cp-1", "r", since = true)
        )
        assertFrame(
            """{"t":"undoTurn","terminalId":"t-1","checkpoint":"cp-1","whole":false,"reqId":"r"}""",
            Wire.undoTurn("t-1", "cp-1", false, "r")
        )
        assertFrame(
            """{"t":"undoTurnRedo","terminalId":"t-1","undo":"u-1","reqId":"r"}""",
            Wire.undoTurnRedo("t-1", "u-1", "r")
        )
    }

    @Test
    fun aRewindWithCodeNamesLpmsCheckpointAndItsFiles() {
        assertFrame(
            """{"t":"rewindAgent","project":"api","terminalId":"t-1","item":"e-1","prompt":"Fix",
                "skip":0,"restore":"both","reqId":"r","checkpoint":"cp-1","paths":["a.ts"],
                "whole":false}""",
            Wire.rewindAgent(
                "api", "t-1", "e-1", "Fix", 0, true, "r",
                checkpoint = "cp-1",
                paths = listOf("a.ts")
            )
        )
        assertFrame(
            """{"t":"rewindAgent","project":"api","terminalId":"t-1","item":"e-1","prompt":"Fix",
                "skip":0,"restore":"conversation","reqId":"r"}""",
            Wire.rewindAgent(
                "api", "t-1", "e-1", "Fix", 0, false, "r",
                checkpoint = "cp-1",
                paths = listOf("a.ts")
            )
        )
    }

    @Test
    fun replies() {
        val turns = decode<UndoTurnsReply>(
            """{"t":"undoTurns","ok":true,"reqId":"r","turns":[{"id":"cp-2","at":2000,"files":3},
                {"id":"cp-1","at":1000},{"at":5}]}"""
        )
        assertEquals(
            listOf(TurnCheckpoint("cp-2", 2000, 3), TurnCheckpoint("cp-1", 1000, null)),
            turns.turns
        )
        assertNull(turns.error)
        assertEquals(
            "The turns couldn't be read.",
            decode<UndoTurnsReply>("""{"t":"undoTurns","reqId":"r"}""").error
        )

        val plan = decode<UndoTurnPlanReply>(
            """{"t":"undoTurnPlan","ok":true,"reqId":"r","plan":{"files":2,"applies":true,"later":0,
                "headMoved":true,"others":true,"covered":false}}"""
        )
        assertEquals(
            UndoPlan(2, applies = true, headMoved = true, others = true, covered = false),
            plan.plan
        )
        val gone = decode<UndoTurnPlanReply>(
            """{"t":"undoTurnPlan","ok":false,"reqId":"r",
                "error":"lpm no longer keeps the files from before this turn."}"""
        )
        assertNull(gone.plan)
        assertEquals("lpm no longer keeps the files from before this turn.", gone.error)

        val undone =
            decode<UndoTurnReply>("""{"t":"undoTurn","ok":true,"reqId":"r","undo":"u-1"}""")
        assertEquals("u-1", undone.undo)
        assertNull(undone.error)
        assertEquals(
            "The turn couldn't be undone.",
            decode<UndoTurnReply>("""{"t":"undoTurn","reqId":"r"}""").error
        )

        val back = decode<UndoTurnRedoReply>("""{"t":"undoTurnRedo","ok":true,"reqId":"r"}""")
        assertNull(back.error)
        assertEquals(
            "The files couldn't be brought back.",
            decode<UndoTurnRedoReply>("""{"t":"undoTurnRedo","reqId":"r"}""").error
        )

        val rewound = decode<Inbound.RewindAgent>(
            """{"t":"rewindAgent","ok":true,"reqId":"r","undo":"u-2"}"""
        )
        assertEquals("u-2", rewound.undo)
        val plain = decode<Inbound.RewindAgent>("""{"t":"rewindAgent","ok":true,"reqId":"r"}""")
        assertNull(plain.undo)
        assertNull(plain.filesError)
        val stayed = decode<Inbound.RewindAgent>(
            """{"t":"rewindAgent","ok":true,"reqId":"r","filesError":"The files stayed."}"""
        )
        assertNull(stayed.error)
        assertEquals("The files stayed.", stayed.filesError)
    }

    @Test
    fun oneFileOfATurnIsUndoneAlone() {
        assertFrame(
            """{"t":"undoFilePlan","terminalId":"t-1","checkpoint":"cp-1","path":"a.ts",
                "reqId":"r"}""",
            Wire.undoFilePlan("t-1", "cp-1", "a.ts", "r")
        )
        assertFrame(
            """{"t":"undoFile","terminalId":"t-1","checkpoint":"cp-1","path":"a.ts","reqId":"r"}""",
            Wire.undoFile("t-1", "cp-1", "a.ts", "r")
        )
        val plan = decode<UndoTurnPlanReply>(
            """{"t":"undoFilePlan","ok":true,"reqId":"r","plan":{"files":3,"applies":true,
                "covered":true,"list":[{"path":"a.ts","added":6,"removed":2},
                {"path":"new.ts","added":9,"removed":0,"created":true},{"added":1}]}}"""
        ).plan!!
        assertEquals(
            listOf(UndoFile("a.ts", 6, 2), UndoFile("new.ts", 9, 0, created = true)),
            plan.list
        )
        assertEquals(1, plan.unlisted)
        assertEquals(
            "Couldn't tell what undoing would do.",
            decode<UndoTurnPlanReply>("""{"t":"undoFilePlan","reqId":"r"}""").error
        )
        val undone =
            decode<UndoTurnReply>("""{"t":"undoFile","ok":true,"reqId":"r","undo":"u-1"}""")
        assertEquals("u-1", undone.undo)
        assertEquals(
            "The file couldn't be undone.",
            decode<UndoTurnReply>("""{"t":"undoFile","reqId":"r"}""").error
        )
        val update = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","project":"api","ok":true,"reset":true,"items":[
                {"id":"a","kind":"prompt","text":"Fix it","undoneFiles":["a.ts"]}]}"""
        ).update
        assertEquals(listOf("a.ts"), update.items.single().undoneFiles)
    }

    @Test
    fun aPromptCarriesLpmsCheckpointOfItsTurn() {
        val update = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","project":"api","ok":true,"reset":true,"items":[
                {"id":"a","kind":"prompt","text":"Fix it","checkpoint":"cp-a"},
                {"id":"b","kind":"prompt","text":"Again","checkpoint":""},
                {"id":"c","kind":"prompt","text":"Older Mac"}]}"""
        ).update
        assertEquals(listOf("cp-a", null, null), update.items.map { it.checkpoint })
    }
}
