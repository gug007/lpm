package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** A to-do put in an open tab's prompt box runs once that prompt is sent from the phone. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerTodoTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()

    private inner class Setup(val scope: TestScope, val t: TestSession, val socket: FakeSocket) {
        val terminals: TerminalsStore = t.store()
        val todos: TodosStore = t.store()
        val runs get() = socket.sentOf("todoRun").map { it.string("id") to it.string("tab") }

        val vm = ComposerViewModel(
            ComposerTarget("t1", "shop", "Claude", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )

        fun receive(frame: String) {
            socket.receive(frame)
            settle()
        }

        fun type(text: String) {
            vm.input.setTextAndPlaceCursorAtEnd(text)
            settle()
        }

        private fun settle() {
            scope.testScheduler.runCurrent()
            Snapshot.sendApplyNotifications()
            scope.testScheduler.runCurrent()
        }

        fun send() {
            assertTrue(vm.send())
            scope.testScheduler.runCurrent()
        }
    }

    private fun TestScope.waitingInTab(): Setup {
        val media = FakeMedia(Files.createTempDirectory("composer").toFile())
        val io = StandardTestDispatcher(testScheduler)
        val t = TestSession(
            this,
            stores = setOf(
                SessionStore.Factory {
                    ComposerSessions(it, media, io, "phone") { testScheduler.currentTime }
                },
                SessionStore.Factory(::HistoryStore),
                SessionStore.Factory(::ServiceLogsStore),
                SessionStore.Factory(::GitStore),
                SessionStore.Factory(::GitExtrasStore),
                SessionStore.Factory(::QueuedPromptsStore),
                SessionStore.Factory(::LpmCommandsStore),
                SessionStore.Factory(::AgentDialogStore),
                SessionStore.Factory(::TodosStore),
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(
            features = listOf(LpmClient.TODOS_FEATURE, LpmClient.TODO_RUN_IN_TAB_FEATURE)
        )
        val s = Setup(this, t, socket)
        s.terminals.openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        backgroundScope.launch { s.vm.uiState.collect {} }
        s.receive(
            """{"t":"terminals","project":"shop","terminals":""" +
                """[{"id":"t1","label":"Claude","project":"shop","cli":"claude"}]}"""
        )
        s.receive(
            """{"t":"todos","rev":1,"ok":true,"items":[{"id":"a","project":"shop",""" +
                """"text":"Fix the cart","status":"todo","tab":"shop|t1","createdAt":1}]}"""
        )
        s.receive(
            """{"t":"composerDraft","id":"t1","text":"Fix the cart","rev":1,""" +
                """"origin":"mac","todo":"a"}"""
        )
        assertEquals("Fix the cart", s.vm.input.text.toString())
        return s
    }

    @Test
    fun `however it is reworded`() = runTest {
        val s = waitingInTab()
        s.type("The basket loses items, repair it")
        s.send()
        assertEquals(listOf("The basket loses items, repair it"), submitted)
        assertEquals(listOf("a" to "t1"), s.runs)
    }

    @Test
    fun `another prompt with its words doesn't run it`() = runTest {
        val s = waitingInTab()
        s.type("")
        s.type("Fix the cart icon")
        s.send()
        assertEquals(listOf("Fix the cart icon"), submitted)
        assertTrue(s.runs.isEmpty())
    }

    @Test
    fun `a chat started from it in the tab it waits in marks it once`() = runTest {
        val s = waitingInTab()
        val todo = s.todos.state.value.items.single()
        assertTrue(s.terminals.submit("t1", todo.text))
        s.todos.runInTab(todo, "claude", "t1")
        assertEquals(listOf("a" to "t1"), s.runs)
    }
}
