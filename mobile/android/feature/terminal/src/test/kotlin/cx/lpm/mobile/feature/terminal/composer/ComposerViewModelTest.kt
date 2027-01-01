package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationResult
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.NoteMentionsStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.ServiceInfo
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ComposerViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()
    private val target = ComposerTarget("t1", "storefront", "Claude", SessionKey.Live)
    private val engine = FakeDictationEngine()
    private val dictation = DictationStore(makeEngine = { engine })

    private class Setup(val t: TestSession, val socket: FakeSocket, val vm: ComposerViewModel)

    private fun TestScope.setup(
        screenOpen: Boolean = true,
        target: ComposerTarget = this@ComposerViewModelTest.target,
        features: List<String> = emptyList()
    ): Setup {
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
                SessionStore.Factory(::NoteMentionsStore),
                SessionStore.Factory(::LpmCommandsStore),
                SessionStore.Factory(::AgentDialogStore),
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(features = features)
        if (screenOpen) {
            t.store<TerminalsStore>().openTerminalScreen(
                "t1",
                this,
                TerminalHooks({ _, _, _, _ ->
                }, {}, { submitted += it }, { _, done -> done("$ npm test\nok") })
            )
        }
        val vm = ComposerViewModel(target, t.sessions, dictation)
        backgroundScope.launch { vm.uiState.collect {} }
        testScheduler.runCurrent()
        return Setup(t, socket, vm)
    }

    private fun TestScope.type(vm: ComposerViewModel, text: String) {
        vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    @Test
    fun `typing reaches the store and is mirrored to the Mac`() = runTest {
        val s = setup()
        type(s.vm, "hello")
        assertEquals("hello", s.vm.uiState.value.composer.text)
        assertTrue(s.vm.uiState.value.canSend)
        testScheduler.advanceTimeBy(300)
        testScheduler.runCurrent()
        assertEquals("hello", s.socket.sentOf("composerDraft").last().string("text"))
    }

    @Test
    fun `a send goes through the terminal, into history, and clears the field`() = runTest {
        val s = setup()
        type(s.vm, "run the tests")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("run the tests"), submitted)
        assertEquals("run the tests", s.socket.sentOf("historyAdd").single().string("text"))
        assertEquals("", s.vm.input.text.toString())
        assertEquals("", s.vm.uiState.value.composer.text)
    }

    @Test
    fun `a reply from the key bar goes out and leaves the draft be`() = runTest {
        val s = setup()
        type(s.vm, "half a thought")
        assertTrue(s.vm.sendReply("Continue"))
        testScheduler.runCurrent()
        assertEquals(listOf("Continue"), submitted)
        assertEquals("Continue", s.socket.sentOf("historyAdd").single().string("text"))
        assertEquals("half a thought", s.vm.input.text.toString())
    }

    @Test
    fun `a send with no terminal on screen keeps the text and says why`() = runTest {
        val s = setup(screenOpen = false)
        type(s.vm, "keep me")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(R.string.composer_not_sent, s.vm.uiState.value.sendWarning)
        assertEquals("keep me", s.vm.input.text.toString())
        s.vm.dismissWarning()
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.sendWarning)
    }

    private fun TestScope.sendWhileAway(s: Setup, text: String) {
        s.socket.fail()
        testScheduler.runCurrent()
        type(s.vm, text)
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
    }

    @Test
    fun `a send while the Mac is away waits, then goes in once the screen comes back`() = runTest {
        val s = setup()
        sendWhileAway(s, "run the tests")
        assertEquals(emptyList<String>(), submitted)
        assertEquals(listOf("run the tests"), s.vm.uiState.value.composer.waiting.map { it.text })
        assertEquals("", s.vm.input.text.toString())
        assertNull(s.vm.uiState.value.sendWarning)

        testScheduler.advanceTimeBy(2_000)
        testScheduler.runCurrent()
        val next = s.t.transport.last
        next.open()
        testScheduler.runCurrent()
        next.receive("""{"t":"ready","serverId":"srv-1","serverName":"Studio Mac"}""")
        next.receive("""{"t":"seed","id":"t1","data":"screen"}""")
        testScheduler.advanceTimeBy(600)
        testScheduler.runCurrent()

        assertEquals(listOf("run the tests"), submitted)
        assertTrue(s.vm.uiState.value.composer.waiting.isEmpty())
        assertEquals("run the tests", next.sentOf("historyAdd").single().string("text"))
    }

    @Test
    fun `a waiting prompt stops after two minutes and Edit puts it back in the field`() = runTest {
        val s = setup()
        sendWhileAway(s, "run the tests")
        testScheduler.advanceTimeBy(120_001)
        testScheduler.runCurrent()
        val prompt = s.vm.uiState.value.composer.waiting.single()
        assertTrue(prompt.expired)

        type(s.vm, "something else")
        s.vm.editWaiting(prompt.id)
        testScheduler.runCurrent()
        assertTrue(s.vm.uiState.value.composer.waiting.isEmpty())
        assertEquals("run the tests", s.vm.input.text.toString())
        assertEquals(2, s.vm.uiState.value.composer.tabs.size)
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `a draft from the Mac fills the field without echoing back`() = runTest {
        val s = setup()
        s.socket.receive(
            """{"t":"composerDraft","id":"t1","text":"from the Mac","rev":3,"origin":"mac"}"""
        )
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        assertEquals("from the Mac", s.vm.input.text.toString())
        assertTrue(s.socket.sentOf("composerDraft").isEmpty())
    }

    @Test
    fun `slash commands complete the fragment being typed`() = runTest {
        val s = setup()
        s.socket.receive(
            """{"t":"slash","id":"t1","commands":[{"name":"review","description":"Review a pull request"}]}"""
        )
        type(s.vm, "please /rev")
        val command = s.vm.uiState.value.slashMatches.single()
        s.vm.pickSlash(command)
        testScheduler.runCurrent()
        assertEquals("please /review ", s.vm.input.text.toString())
        assertTrue(s.vm.uiState.value.slashMatches.isEmpty())
    }

    @Test
    fun `mentions offer files and insert the picked path`() = runTest {
        val s = setup()
        s.socket.receive(
            """{"t":"mentions","project":"storefront","entries":[{"path":"app/page.tsx","changed":true}]}"""
        )
        type(s.vm, "look at @pa")
        assertTrue(s.vm.uiState.value.mentionActive)
        assertEquals(listOf("app/page.tsx"), s.vm.uiState.value.mentions.changed.map { it.path })
        s.vm.pickPath("app/page.tsx")
        testScheduler.runCurrent()
        assertEquals("look at @app/page.tsx ", s.vm.input.text.toString())
        type(s.vm, "follow @br")
        s.vm.pickPath("docs/Brand guide.md")
        testScheduler.runCurrent()
        assertEquals("follow @\"docs/Brand guide.md\" ", s.vm.input.text.toString())
    }

    @Test
    fun `a place on another computer goes in verbatim without an at sign`() = runTest {
        val s = setup()
        s.socket.receive(
            """{"t":"mentions","project":"storefront","entries":[],""" +
                """"computers":[{"name":"Mac mini","access":"commands",""" +
                """"places":[{"label":"Home folder","path":"Mac mini:~",""" +
                """"insert":"Mac mini:~ (on another computer)"}]}]}"""
        )
        type(s.vm, "copy it to @hom")
        val place = s.vm.uiState.value.mentions.computers.single().places.single()
        assertTrue(s.vm.uiState.value.showsMentionMenu)
        s.vm.pickPlace(place)
        testScheduler.runCurrent()
        assertEquals("copy it to Mac mini:~ (on another computer) ", s.vm.input.text.toString())
    }

    private fun TestScope.setupWithIssues(): Setup {
        val s = setup(features = listOf("gitIssues"))
        s.vm.onAppear()
        testScheduler.runCurrent()
        s.socket.receive(
            """{"t":"gitIssues","project":"storefront","ok":true,"issues":[""" +
                """{"number":45,"title":"Cart badge keeps the old count","labels":["bug"]},""" +
                """{"number":38,"title":"Split checkout into two steps"}]}"""
        )
        return s
    }

    @Test
    fun `a picked issue is read and goes in where the fragment was`() = runTest {
        val s = setupWithIssues()
        type(s.vm, "look at @check")
        val issue = s.vm.uiState.value.mentions.issues.single()
        assertEquals(38, issue.number)
        s.vm.pickIssue(issue)
        testScheduler.runCurrent()
        assertEquals("look at ", s.vm.input.text.toString())
        val asked = s.socket.sentOf("gitIssue").single()
        s.socket.receive(
            """{"t":"gitIssue","project":"storefront","number":38,"ok":true,""" +
                """"reqId":"${asked.string("reqId")}",""" +
                """"issue":{"number":38,"mention":"Issue #38:\n```\n#38 Split checkout\n```\n"}}"""
        )
        testScheduler.runCurrent()
        assertEquals(
            "look at Issue #38:\n```\n#38 Split checkout\n```\n",
            s.vm.input.text.toString()
        )
    }

    @Test
    fun `an issue that can't be read says why and leaves the prompt alone`() = runTest {
        val s = setupWithIssues()
        type(s.vm, "look at @check")
        s.vm.pickIssue(s.vm.uiState.value.mentions.issues.single())
        testScheduler.runCurrent()
        val asked = s.socket.sentOf("gitIssue").single()
        s.socket.receive(
            """{"t":"gitIssue","project":"storefront","number":38,"ok":false,""" +
                """"reqId":"${asked.string("reqId")}","error":"gh isn't signed in."}"""
        )
        testScheduler.runCurrent()
        assertEquals("gh isn't signed in.", s.vm.uiState.value.issueError)
        assertEquals("look at ", s.vm.input.text.toString())
        s.vm.dismissIssueError()
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.issueError)
    }

    @Test
    fun `a note holding what's typed is offered, and goes in whole`() = runTest {
        val s = setup(features = listOf("notesMentions"))
        type(s.vm, "before you start @bill")
        testScheduler.runCurrent()
        val asked = s.socket.sentOf("notesMentions").last()
        assertEquals("bill", asked.string("query"))
        s.socket.receive(
            """{"t":"notesMentions","project":"storefront","query":"bill","ok":true,""" +
                """"reqId":"${asked.string("reqId")}","notes":[{"id":"n1","ts":1,""" +
                """"chatTitle":"General","text":"Before the billing release, migrate"}]}"""
        )
        testScheduler.runCurrent()
        val note = s.vm.uiState.value.mentions.notes.single()
        s.vm.pickNote(note)
        testScheduler.runCurrent()
        assertEquals(
            "before you start Project note:\n```\nBefore the billing release, migrate\n```\n",
            s.vm.input.text.toString()
        )
    }

    @Test
    fun `a Mac that can't send its notes is never asked for them`() = runTest {
        val s = setup()
        type(s.vm, "@bill")
        testScheduler.runCurrent()
        assertTrue(s.socket.sentOf("notesMentions").isEmpty())
    }

    @Test
    fun `a Mac that doesn't read issues is never asked for them`() = runTest {
        val s = setup()
        s.vm.onAppear()
        testScheduler.runCurrent()
        assertEquals(0, s.socket.sentOf("gitIssues").size)
    }

    @Test
    fun `branches join the mentions once a fragment is typed`() = runTest {
        val s = setup()
        s.vm.onAppear()
        testScheduler.runCurrent()
        assertEquals(1, s.socket.sentOf("gitBranches").size)
        s.socket.receive(
            """{"t":"gitBranches","ok":true,"project":"storefront","current":"main",""" +
                """"branches":[{"name":"main"},{"name":"feat/checkout","remote":"origin"}]}"""
        )
        type(s.vm, "rebase on @")
        assertTrue(s.vm.uiState.value.mentions.branches.isEmpty())
        type(s.vm, "rebase on @chec")
        val branches = s.vm.uiState.value.mentions.branches
        assertEquals(listOf("origin/feat/checkout"), branches.map { it.id })
        s.vm.pickBranch("feat/checkout")
        testScheduler.runCurrent()
        assertEquals("rebase on @feat/checkout ", s.vm.input.text.toString())
    }

    @Test
    fun `the terminal's output and a service's logs go in as context blocks`() = runTest {
        val s = setup()
        type(s.vm, "why @")
        s.vm.pickTerminalOutput()
        testScheduler.runCurrent()
        assertEquals(
            "why \n\nTerminal output:\n```\n$ npm test\nok\n```\n",
            s.vm.input.text.toString()
        )

        type(s.vm, "and @")
        s.vm.pickServiceLog(
            ServiceInfo("web", paneIndex = 0, running = true, cmd = "", port = 3000)
        )
        testScheduler.runCurrent()
        assertEquals(0, s.socket.sentOf("serviceLogs").single()["paneIndex"].toString().toInt())
        s.socket.receive(
            """{"t":"serviceLogs","project":"storefront","paneIndex":0,"ok":true,"text":"GET / 200"}"""
        )
        testScheduler.runCurrent()
        assertEquals("and \n\nweb logs:\n```\nGET / 200\n```\n", s.vm.input.text.toString())
    }

    @Test
    fun `an upload reply finds its chip through the session`() = runTest {
        val s = setup()
        s.vm.addImage(PickedUri("img:shot"))
        testScheduler.runCurrent()
        val upload = s.socket.sentOf("upload").single()
        assertEquals(SendState.Pending, s.vm.uiState.value.composer.sendState)
        s.socket.receive(
            """{"t":"upload","id":"t1","ok":true,"reqId":"${upload.string(
                "reqId"
            )}","path":"/up/shot.jpg"}"""
        )
        testScheduler.runCurrent()
        assertEquals(SendState.Ready("/up/shot.jpg"), s.vm.uiState.value.composer.sendState)
    }

    @Test
    fun `a rewrite's reply replaces the text`() = runTest {
        val s = setup()
        type(s.vm, "make it better")
        s.vm.setVariants(FREEFORM_KEY, 1)
        s.vm.startRewrite("Improve", FREEFORM_KEY)
        testScheduler.runCurrent()
        assertTrue(s.vm.uiState.value.composer.transforming)
        val reqId = s.socket.sentOf("transform").single().string("reqId")
        s.socket.receive(
            """{"t":"transform","reqId":"$reqId","idx":0,"ok":true,"text":"Make it better."}"""
        )
        s.socket.receive("""{"t":"transformDone","reqId":"$reqId","ok":true}""")
        testScheduler.runCurrent()
        assertFalse(s.vm.uiState.value.composer.transforming)
        assertEquals("Make it better.", s.vm.input.text.toString())
    }

    @Test
    fun `a reply box sends to its own destination and offers no slash commands`() = runTest {
        val replyTarget =
            ComposerTarget(
                "automation:storefront:nightly:1",
                "storefront",
                "Nightly",
                SessionKey.Live,
                terminalTools = false
            )
        val s = setup(screenOpen = false, target = replyTarget)
        assertTrue(s.socket.sentOf("slash").isEmpty())
        s.socket.receive(
            """{"t":"slash","id":"automation:storefront:nightly:1","commands":[{"name":"review"}]}"""
        )
        type(s.vm, "/re")
        assertTrue(s.vm.uiState.value.slashMatches.isEmpty())
        assertFalse(s.vm.uiState.value.memoryAvailable)

        val replies = mutableListOf<String>()
        type(s.vm, "try again with more logs")
        assertTrue(s.vm.send { replies += it })
        testScheduler.runCurrent()
        assertEquals(listOf("try again with more logs"), replies)
        assertTrue(submitted.isEmpty())
        assertNull(s.vm.uiState.value.sendWarning)
        assertEquals("", s.vm.input.text.toString())
        assertEquals(
            "automation:storefront:nightly:1",
            s.socket.sentOf("historyAdd").single().string("id")
        )
    }

    @Test
    fun `saving a draft goes to the Mac's history`() = runTest {
        val s = setup()
        type(s.vm, "later")
        s.vm.saveDraft()
        testScheduler.runCurrent()
        assertEquals("later", s.socket.sentOf("historySaveDraft").single().string("message"))
        assertEquals(R.string.composer_saved_to_drafts, s.vm.uiState.value.sendWarning)
    }

    @Test
    fun `dictated words land in the field, after what's typed`() = runTest {
        val s = setup()
        s.vm.input.setTextAndPlaceCursorAtEnd("Please")
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        s.vm.startDictation()
        testScheduler.runCurrent()
        assertTrue(s.vm.uiState.value.takeActive)
        s.vm.stopDictation()
        engine.finished?.invoke(DictationResult.Words("run the tests"))
        testScheduler.runCurrent()
        assertEquals("Please run the tests", s.vm.input.text.toString())
        assertFalse(s.vm.uiState.value.stripShown)
    }

    @Test
    fun `dictated words stay with the prompt the take started on`() = runTest {
        val s = setup()
        s.vm.startDictation()
        s.vm.newTab()
        testScheduler.runCurrent()
        s.vm.stopDictation()
        engine.finished?.invoke(DictationResult.Words("first prompt"))
        testScheduler.runCurrent()
        assertEquals("", s.vm.input.text.toString())
        s.vm.switchTab(0)
        testScheduler.runCurrent()
        assertEquals("first prompt", s.vm.input.text.toString())
    }

    @Test
    fun `dictated words reach the screen's prompt if theirs has closed`() = runTest {
        val s = setup()
        s.vm.startDictation()
        s.vm.newTab()
        s.vm.closeTab(0)
        testScheduler.runCurrent()
        s.vm.stopDictation()
        engine.finished?.invoke(DictationResult.Words("kept"))
        testScheduler.runCurrent()
        assertEquals("kept", s.vm.input.text.toString())
    }

    @Test
    fun `a take in progress holds a send back`() = runTest {
        val s = setup()
        s.vm.input.setTextAndPlaceCursorAtEnd("hello")
        s.vm.startDictation()
        testScheduler.runCurrent()
        assertFalse(s.vm.send())
        assertTrue(submitted.isEmpty())
    }

    @Test
    fun `a prompt opened from Drafts is sent and saved as that draft`() = runTest {
        val s = setup()
        s.vm.loadFromHistory("Fix the spacing", draft = "h1")
        testScheduler.runCurrent()
        type(s.vm, "Fix the spacing on phones")
        s.vm.saveDraft()
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals("h1", s.socket.sentOf("historySaveDraft").single().string("draft"))
        assertEquals("h1", s.socket.sentOf("historyAdd").single().string("draft"))

        type(s.vm, "And the header")
        assertTrue(s.vm.send())
        s.vm.loadFromHistory("Fix the spacing", draft = "h1")
        type(s.vm, "Run every test again")
        assertTrue(s.vm.send())
        type(s.vm, "echo hello")
        s.vm.loadFromHistory("Fix the spacing", draft = "h1")
        assertTrue(s.vm.send())
        s.vm.sendRaw("Fix the footer", draft = "h2")
        testScheduler.runCurrent()
        assertEquals(
            listOf(null, null, null, "h2"),
            s.socket.sentOf("historyAdd").drop(1).map { it.string("draft") }
        )
    }

    @Test
    fun `a History pick fills an empty field, and goes after a draft with Undo`() = runTest {
        val s = setup()
        s.vm.loadFromHistory("Fix the spacing")
        testScheduler.runCurrent()
        assertEquals("Fix the spacing", s.vm.input.text.toString())
        assertNull(s.vm.uiState.value.restore)

        type(s.vm, "echo hello")
        s.vm.loadFromHistory("Fix the spacing")
        testScheduler.runCurrent()
        assertEquals("echo hello\n\nFix the spacing", s.vm.input.text.toString())
        val restore = s.vm.uiState.value.restore!!
        assertEquals("echo hello", restore.text)

        s.vm.dismissRestore()
        s.vm.restore(restore)
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.restore)
        assertEquals("echo hello", s.vm.input.text.toString())
        testScheduler.advanceTimeBy(300)
        testScheduler.runCurrent()
        assertEquals("echo hello", s.socket.sentOf("composerDraft").last().string("text"))
    }
}
