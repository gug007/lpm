package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.TurnToast
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class UndoTurnStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private val target = UndoTarget("api", "t-1", "cp-1", "Fix the login")

    @Test
    fun onlyAMacThatUndoesTurnsOffersIt() = runTest {
        val old = SessionHarness(this)
        old.connectReady(features = listOf(LpmClient.REWIND_AGENT_FEATURE))
        assertFalse(old.session.store<UndoTurnStore>().canUndoTurn)

        val h = SessionHarness(this)
        h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        assertTrue(h.session.store<UndoTurnStore>().canUndoTurn)
    }

    @Test
    fun anUndoAsksThePlanThenTheReaderThenUndoes() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        store.start(target)
        settle()
        assertEquals(setOf("t-1"), store.state.value.checking)
        val asked = live.sentOf("undoTurnPlan").single()
        assertEquals("cp-1", asked.string("checkpoint"))
        assertNull(asked["paths"])
        live.receive(
            """{"t":"undoTurnPlan","ok":true,"reqId":"${asked.string("reqId")}",""" +
                """"plan":{"files":2,"applies":false,"later":1,"headMoved":true,""" +
                """"others":false,"covered":true}}"""
        )
        settle()
        val ask = store.state.value.ask!!
        assertEquals(emptySet<String>(), store.state.value.checking)
        assertEquals(UndoPlan(2, applies = false, later = 1, headMoved = true), ask.plan)
        assertEquals(target, ask.target)

        store.answer(ask, go = true)
        settle()
        assertNull(store.state.value.ask)
        assertEquals(TurnToast.Says.RewindingFiles, store.state.value.toast?.says)
        val undo = live.sentOf("undoTurn").single()
        assertEquals("t-1", undo.string("terminalId"))
        assertEquals("cp-1", undo.string("checkpoint"))
        assertEquals(true, undo.bool("whole"))
        live.receive(
            """{"t":"undoTurn","ok":true,"reqId":"${undo.string("reqId")}","undo":"u-9"}"""
        )
        settle()
        val done = store.state.value.toast!!
        assertEquals(TurnToast.Says.FilesRewound, done.says)
        assertEquals("u-9", done.undo)
        assertEquals("Fix the login", done.tell)

        settle(9_000)
        assertEquals(done, store.state.value.toast)
        store.bringBack("t-1", "u-9")
        settle()
        assertEquals(TurnToast.Says.BringingBack, store.state.value.toast?.says)
        val redo = live.sentOf("undoTurnRedo").single()
        assertEquals("u-9", redo.string("undo"))
        live.receive("""{"t":"undoTurnRedo","ok":true,"reqId":"${redo.string("reqId")}"}""")
        settle()
        assertEquals(TurnToast.Says.FilesBack, store.state.value.toast?.says)
        settle(2_000)
        assertEquals("its own time", TurnToast.Says.FilesBack, store.state.value.toast?.says)
        settle(5_000)
        assertNull("gone with no screen on it", store.state.value.toast)
    }

    @Test
    fun anUndoNamesTheFilesTheTurnsEditsName() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        h.session.store<UndoTurnStore>().start(target.copy(paths = listOf("a.ts", ".env")))
        settle()
        val asked = live.sentOf("undoTurnPlan").single()
        assertEquals(listOf("a.ts", ".env"), asked.strings("paths"))
        assertNull(asked["since"])
    }

    @Test
    fun aQuestionIsAnsweredOnceAndNoKeepsTheFiles() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        store.start(target)
        settle()
        val asked = live.sentOf("undoTurnPlan").single()
        live.receive(
            """{"t":"undoTurnPlan","ok":true,"reqId":"${asked.string(
                "reqId"
            )}","plan":{"files":1,"applies":true}}"""
        )
        settle()
        val ask = store.state.value.ask!!
        store.answer(ask, go = false)
        store.answer(ask, go = true)
        settle()
        assertNull(store.state.value.ask)
        assertTrue(live.sentOf("undoTurn").isEmpty())
    }

    @Test
    fun aTurnLpmNoLongerKeepsSaysSo() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        store.start(target)
        settle()
        val asked = live.sentOf("undoTurnPlan").single()
        live.receive(
            """{"t":"undoTurnPlan","ok":false,"reqId":"${asked.string("reqId")}",""" +
                """"error":"lpm no longer keeps the files from before this turn."}"""
        )
        settle()
        assertNull(store.state.value.ask)
        val toast = store.state.value.toast!!
        assertEquals(TurnToast.Says.Failed, toast.says)
        assertEquals("lpm no longer keeps the files from before this turn.", toast.error)
    }

    @Test
    fun aTapWhileTheAgentWorksSaysToWait() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        store.hold("t-1")
        assertEquals(TurnToast.Says.Wait, store.state.value.toast?.says)
        assertFalse(store.state.value.toast!!.busy)
        assertTrue(live.sentOf("undoTurnPlan").isEmpty())
    }

    @Test
    fun theTurnsToUndoAreListedNewestFirst() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        val turns = async { store.turns("t-1") }
        settle()
        val asked = live.sentOf("undoTurns").single()
        assertEquals("t-1", asked.string("terminalId"))
        live.receive(
            """{"t":"undoTurns","ok":true,"reqId":"${asked.string("reqId")}","turns":""" +
                """[{"id":"cp-2","at":2000,"files":3},{"id":"cp-1","at":1000}]}"""
        )
        settle()
        assertEquals(
            UndoableTurns(
                listOf(TurnCheckpoint("cp-2", 2000, 3), TurnCheckpoint("cp-1", 1000, null)),
                null
            ),
            turns.await()
        )
    }

    @Test
    fun aRewindKeepsItsCheckpointOnlyWhenLpmHoldsEveryFile() = runTest {
        val plan = ConversationRewind.Plan(
            "p-1",
            "Fix the login",
            0,
            2,
            paths = listOf("a.ts", "b.ts"),
            checkpoint = "cp-1"
        )
        for (covered in listOf(true, false)) {
            val h = SessionHarness(this)
            val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
            val store: UndoTurnStore = h.session.store()
            val kept = async { store.withLpmFiles(plan) }
            settle()
            val asked = live.sentOf("undoTurnPlan").single()
            assertEquals(listOf("a.ts", "b.ts"), asked.strings("paths"))
            assertEquals(true, asked.bool("since"))
            live.receive(
                """{"t":"undoTurnPlan","ok":true,"reqId":"${asked.string("reqId")}",""" +
                    """"plan":{"files":2,"applies":true,"covered":$covered}}"""
            )
            settle()
            val files = ConversationRewind.Files(2, whole = true, others = false)
            assertEquals(if (covered) "cp-1" else null, kept.await().checkpoint)
            assertEquals("an older Mac", files.takeIf { covered }, kept.await().files)
        }
    }

    @Test
    fun aRewindSaysWhatLpmPutsBackAndWhetherItsTheChatsAlone() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(
            features = listOf(LpmClient.REWIND_AGENT_FEATURE, LpmClient.UNDO_TURN_FEATURE)
        )
        val plan = ConversationRewind.Plan(
            "p-1",
            "x",
            0,
            1,
            paths = listOf("a.ts"),
            checkpoint = "cp-1"
        )
        val asked = async { h.session.store<UndoTurnStore>().withLpmFiles(plan) }
        settle()
        val reqId = live.sentOf("undoTurnPlan").single().string("reqId")
        live.receive(
            """{"t":"undoTurnPlan","ok":true,"reqId":"$reqId","plan":{"files":4,""" +
                """"applies":true,"others":true,"covered":true,"since":true}}"""
        )
        settle()
        val full = asked.await()
        assertEquals(ConversationRewind.Files(4, whole = false, others = true), full.files)
        assertEquals(4, full.count)

        val conversations: ConversationStore = h.session.store()
        val rewound = async { conversations.rewind("t-1", "api", full, code = true) }
        settle()
        assertEquals(false, live.sentOf("rewindAgent").single().bool("whole"))
        rewound.cancel()
    }

    @Test
    fun filesThatStayedAreSaidApartFromTheRewind() = runTest {
        val why = "Claude went back, but lpm couldn't put the files back. Try again."
        for (said in listOf(""""ok":true,"filesError":"$why"""", """"ok":false,"error":"$why"""")) {
            val h = SessionHarness(this)
            val live = h.connectReady(
                features = listOf(LpmClient.REWIND_AGENT_FEATURE, LpmClient.UNDO_TURN_FEATURE)
            )
            val conversations: ConversationStore = h.session.store()
            val plan = ConversationRewind.Plan("p-1", "x", 0, 1, checkpoint = "cp-1")
            val error = async { conversations.rewind("t-1", "api", plan, code = true) }
            settle()
            val reqId = live.sentOf("rewindAgent").single().string("reqId")
            live.receive("""{"t":"rewindAgent",$said,"reqId":"$reqId"}""")
            settle()
            assertNull(said, error.await())
            val toast = h.session.store<UndoTurnStore>().state.value.toast!!
            assertEquals(TurnToast.Says.FilesStayed, toast.says)
            assertEquals("Try again.", toast.error)
            assertNull(toast.undo)
        }
    }

    @Test
    fun aRewindASlowMacTakesLongOverIsWaitedFor() = runTest {
        for ((stop, slowest) in listOf(false to 80_000L, true to 100_000L)) {
            val h = SessionHarness(this)
            val live = h.connectReady(features = listOf(LpmClient.REWIND_AGENT_FEATURE))
            val conversations: ConversationStore = h.session.store()
            val plan = ConversationRewind.Plan("p-1", "x", 0, 1)
            val error = async { conversations.rewind("t-1", "api", plan, false, stop = stop) }
            settle()
            val reqId = live.sentOf("rewindAgent").single().string("reqId")
            settleAlive(live, slowest)
            assertTrue(error.isActive)
            live.receive("""{"t":"rewindAgent","ok":true,"reqId":"$reqId"}""")
            settle()
            assertNull(error.await())
        }
    }

    @Test
    fun aRewindWhoseFilesLpmPutBackOffersItsUndo() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(
            features = listOf(LpmClient.REWIND_AGENT_FEATURE, LpmClient.UNDO_TURN_FEATURE)
        )
        val conversations: ConversationStore = h.session.store()
        val plan = ConversationRewind.Plan(
            "p-1",
            "x",
            0,
            1,
            paths = listOf("a.ts"),
            checkpoint = "cp-1"
        )
        val error = async { conversations.rewind("t-1", "api", plan, code = true) }
        settle()
        val sent = live.sentOf("rewindAgent").single()
        assertEquals("both", sent.string("restore"))
        assertEquals("cp-1", sent.string("checkpoint"))
        assertEquals(listOf("a.ts"), sent.strings("paths"))
        live.receive(
            """{"t":"rewindAgent","ok":true,"reqId":"${sent.string("reqId")}","undo":"u-1"}"""
        )
        settle()
        assertNull(error.await())
        val toast = h.session.store<UndoTurnStore>().state.value.toast!!
        assertEquals(TurnToast.Says.Rewound, toast.says)
        assertEquals("u-1", toast.undo)
        assertEquals("t-1", toast.terminal)
    }

    @Test
    fun oneFileIsUndoneAloneAndNamedInWhatItSays() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(
            features = listOf(LpmClient.UNDO_TURN_FEATURE, LpmClient.UNDO_FILE_FEATURE)
        )
        val store: UndoTurnStore = h.session.store()
        assertTrue(store.canUndoFile)
        val file = UndoTarget.File("/work/api/src/a.ts", "a.ts", "src/a.ts")
        val one = target.copy(file = file)
        store.start(one)
        settle()
        val asked = live.sentOf("undoFilePlan").single()
        assertEquals("t-1", asked.string("terminalId"))
        assertEquals("cp-1", asked.string("checkpoint"))
        assertEquals("/work/api/src/a.ts", asked.string("path"))
        live.receive(
            """{"t":"undoFilePlan","ok":true,"reqId":"${asked.string("reqId")}",""" +
                """"plan":{"files":1,"applies":true,"covered":true,""" +
                """"list":[{"path":"src/a.ts","added":6,"removed":2}]}}"""
        )
        settle()
        store.answer(store.state.value.ask!!, go = true)
        settle()
        val undoing = store.state.value.toast!!
        assertEquals(TurnToast.Says.Undoing to file, undoing.says to undoing.file)
        val undo = live.sentOf("undoFile").single()
        assertEquals("/work/api/src/a.ts", undo.string("path"))
        assertTrue(live.sentOf("undoTurn").isEmpty())
        live.receive(
            """{"t":"undoFile","ok":true,"reqId":"${undo.string("reqId")}","undo":"u-3"}"""
        )
        settle()
        val done = store.state.value.toast!!
        assertEquals(TurnToast.Says.Undone to file, done.says to done.file)
        assertEquals("u-3", done.undo)

        store.start(one)
        settle()
        live.receive(
            """{"t":"undoFilePlan","ok":false,"error":"Changed since.",""" +
                """"reqId":"${live.sentOf("undoFilePlan").last().string("reqId")}"}"""
        )
        settle()
        val failed = store.state.value.toast!!
        assertEquals("Changed since." to file, failed.error to failed.file)
    }

    @Test
    fun anOlderMacUndoesOnlyWholeTurns() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.UNDO_TURN_FEATURE))
        val store: UndoTurnStore = h.session.store()
        assertFalse(store.canUndoFile)
        store.start(target.copy(file = UndoTarget.File("a.ts", "a.ts", "a.ts")))
        settle()
        assertTrue(live.sentOf("undoFilePlan").isEmpty())
        assertTrue(live.sentOf("undoTurnPlan").isEmpty())
    }

    @Test
    fun aRewindFromAnOlderMacAsksNothing() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.REWIND_AGENT_FEATURE))
        val store: UndoTurnStore = h.session.store()
        val plan = ConversationRewind.Plan(
            "p-1",
            "x",
            0,
            1,
            paths = listOf("a.ts"),
            checkpoint = "cp-1"
        )
        assertNull(store.withLpmFiles(plan).checkpoint)
        assertTrue(live.sentOf("undoTurnPlan").isEmpty())
    }
}
