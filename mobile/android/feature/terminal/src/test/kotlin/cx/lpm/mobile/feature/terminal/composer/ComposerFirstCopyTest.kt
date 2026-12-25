package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** "Run in duplicates": this terminal's own run, and what stays in the box when it can't go. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerFirstCopyTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()

    private class Setup(val socket: FakeSocket, val vm: ComposerViewModel)

    private fun TestScope.setup(): Setup {
        val media = FakeMedia(Files.createTempDirectory("first-copy").toFile())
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
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(
            t.savedMac(),
            features = listOf("agentDialog", "agentDialogInput")
        )
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[{"id":"t1",""" +
                """"label":"Review","project":"storefront","cli":"claude","action":"review"}]}"""
        )
        val vm = ComposerViewModel(
            ComposerTarget("t1", "storefront", "Review", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )
        backgroundScope.launch { vm.uiState.collect {} }
        vm.composerShown(true)
        testScheduler.runCurrent()
        return Setup(socket, vm)
    }

    /** Claude stops on a question whose highlighted answer Enter would pick. */
    private fun Setup.asks() {
        socket.receive(
            """{"t":"projects","projects":[{"name":"storefront","running":true,""" +
                """"statusEntries":[{"key":"claude_code_1","value":"Waiting","priority":30,""" +
                """"timestamp":1000,"paneID":"t1"}]}]}"""
        )
        socket.receive(
            """{"t":"agentDialog","project":"storefront","terminalId":"t1",""" +
                """"key":"claude_code_1","ts":1000,"dialog":{"id":"d-1","question":"Go on?",""" +
                """"details":[],"options":[{"key":"1","label":"Yes","description":"",""" +
                """"typed":false,"selected":true},{"key":"2","label":"No","description":"",""" +
                """"typed":false}]}}"""
        )
    }

    private fun TestScope.type(vm: ComposerViewModel, text: String) {
        vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    private fun TestScope.attach(s: Setup, name: String) {
        s.vm.addImage(PickedUri("img:$name"))
        testScheduler.runCurrent()
    }

    /** The Mac has the last file picked at [path], or couldn't take it. */
    private fun TestScope.uploaded(s: Setup, path: String?) {
        val reqId = s.socket.sentOf("upload").last().string("reqId")
        val end = if (path != null) "\"path\":\"$path\"" else "\"error\":\"Disk is full\""
        s.socket.receive(
            """{"t":"upload","id":"t1","ok":${path != null},"reqId":"$reqId",$end}"""
        )
        testScheduler.runCurrent()
    }

    private val ComposerViewModel.files get() = uiState.value.composer.attachments

    @Test
    fun `the duplicates' prompt leaves the box once it runs here too`() = runTest {
        val s = setup()
        testScheduler.runCurrent()
        type(s.vm, "Tidy the readme")
        val first = s.vm.firstCopy(3)!!
        assertEquals(
            DuplicateRun("Tidy the readme", copies = 2, action = "review", agent = "claude"),
            first.run
        )
        s.vm.sendFirstCopy(first, first.run.body(" "))
        testScheduler.runCurrent()
        assertEquals("a blank one goes nowhere", emptyList<String>(), submitted)
        assertEquals("Tidy the readme", s.vm.input.text.toString())
        s.vm.sendFirstCopy(first, first.run.body("Tidy the readme, then the docs"))
        testScheduler.runCurrent()
        assertEquals(listOf("Tidy the readme, then the docs"), submitted)
        assertEquals("", s.vm.input.text.toString())
    }

    @Test
    fun `the duplicates' files go with the prompt, as Send sends them`() = runTest {
        val s = setup()
        type(s.vm, "Match these")
        attach(s, "one")
        uploaded(s, "/up/one.jpg")
        attach(s, "two")
        assertNull("one is still on its way", s.vm.firstCopy(2))
        testScheduler.runCurrent()
        assertEquals(R.string.composer_still_uploading, s.vm.uiState.value.sendWarning)

        uploaded(s, "/up/two.jpg")
        val first = s.vm.firstCopy(2)!!
        assertEquals(listOf("/up/one.jpg", "/up/two.jpg"), first.run.files)
        s.vm.sendFirstCopy(first, first.run.body("Match these two"))
        testScheduler.runCurrent()
        assertEquals(listOf("Match these two /up/one.jpg /up/two.jpg"), submitted)
        assertEquals("", s.vm.input.text.toString())
        assertTrue(s.vm.files.isEmpty())
    }

    @Test
    fun `the duplicates' prompt and files stay while the agent's question waits`() = runTest {
        val s = setup()
        type(s.vm, "Match this")
        attach(s, "one")
        uploaded(s, "/up/one.jpg")
        val first = s.vm.firstCopy(2)!!
        s.asks()
        testScheduler.runCurrent()
        s.vm.sendFirstCopy(first, first.run.body("Match this"))
        testScheduler.runCurrent()
        assertTrue(submitted.isEmpty())
        assertEquals("Match this", s.vm.input.text.toString())
        assertEquals(listOf("/up/one.jpg"), s.vm.files.map { it.macPath })
    }

    @Test
    fun `the duplicates' prompt and files stay when the Mac is away`() = runTest {
        val s = setup()
        type(s.vm, "Match this")
        attach(s, "one")
        uploaded(s, "/up/one.jpg")
        val first = s.vm.firstCopy(2)!!
        s.socket.fail()
        testScheduler.runCurrent()
        s.vm.sendFirstCopy(first, first.run.body("Match this"))
        testScheduler.runCurrent()
        assertTrue(submitted.isEmpty())
        assertEquals(R.string.composer_not_sent, s.vm.uiState.value.sendWarning)
        assertEquals("Match this", s.vm.input.text.toString())
        assertEquals(listOf("/up/one.jpg"), s.vm.files.map { it.macPath })
    }

    @Test
    fun `a file that never reached the Mac stays, and the rest goes`() = runTest {
        val s = setup()
        type(s.vm, "Match these")
        attach(s, "one")
        uploaded(s, "/up/one.jpg")
        attach(s, "two")
        uploaded(s, null)
        val first = s.vm.firstCopy(2)!!
        s.vm.sendFirstCopy(first, first.run.body("Match these"))
        testScheduler.runCurrent()
        assertEquals(listOf("Match these /up/one.jpg"), submitted)
        assertEquals("", s.vm.input.text.toString())
        assertEquals(listOf(true), s.vm.files.map { it.isFailed })
        assertEquals(R.string.composer_dropped_failures, s.vm.uiState.value.sendWarning)
    }
}
