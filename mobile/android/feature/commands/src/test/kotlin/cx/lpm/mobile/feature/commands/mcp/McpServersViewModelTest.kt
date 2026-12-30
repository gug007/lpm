package cx.lpm.mobile.feature.commands.mcp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.commands.McpServersStore
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.commands.settle
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Switching, saving and leaving an MCP server against the demo Mac. */
@RunWith(RobolectricTestRunner::class)
class McpServersViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val resources = ApplicationProvider.getApplicationContext<Context>().resources
    private val TestSession.mcp: McpServersStore get() = store()
    private val TestSession.toast: McpToast? get() = mcp.state.value.toast

    private val TestSession.buttons: List<String> get() = toast?.actions.orEmpty().map { it.label }

    private fun TestScope.mcpSession(): TestSession =
        TestSession(this, setOf(SessionStore.Factory(::McpServersStore))).apply {
            enterDemo()
            settle()
            mcp.open("storefront")
            settle()
        }

    private fun TestSession.row(key: String): McpServerRow =
        mcp.state.value.lists.getValue("storefront").servers.single { it.key == key }

    private fun TestScope.form(t: TestSession, key: String): McpServerFormViewModel {
        val editing = McpEditing.Server(key)
        val vm = McpServerFormViewModel("storefront", SessionKey.Live, editing, t.sessions)
        backgroundScope.launch { vm.uiState.collect {} }
        t.settle()
        return vm
    }

    private val McpServerFormViewModel.draft: McpDraft get() = uiState.value.draft!!

    @Test
    fun `switching one off offers to turn Codex off too`() = runTest {
        val t = mcpSession()
        val vm = McpServersViewModel("storefront", SessionKey.Live, t.sessions)
        vm.setOn(t.row("global:context7"), on = false, agent = null, words = resources)
        t.settle()
        assertEquals("context7 is off in Claude Code here.", t.toast?.text)
        assertEquals(
            "Codex still uses it in every project. Claude Code runs it until it restarts.",
            t.toast?.detail
        )
        assertEquals(listOf("Restart Claude Code", "Turn off in Codex too"), t.buttons)
        t.toast?.actions?.last()?.run?.invoke()
        t.settle()
        assertEquals("context7 is off in Codex in every project.", t.toast?.text)
        assertEquals("2 agents run it until they restart.", t.toast?.detail)
        assertEquals(listOf("Restart 2 agents"), t.buttons)
        assertFalse(t.row("global:context7").agents.any { it.on })
    }

    @Test
    fun `saving on the way out closes the form and a plain save keeps it open`() = runTest {
        val t = mcpSession()
        val vm = form(t, "project:postgres")
        vm.edit { it.copy(command = "bunx") }
        vm.write(resources)
        t.settle()
        assertFalse(vm.uiState.value.closed)
        assertFalse(vm.draft.isDirty)
        vm.edit { it.copy(command = "npx") }
        vm.write(resources, leaving = true)
        t.settle()
        assertTrue(vm.uiState.value.closed)
        assertEquals("Saved postgres.", t.toast?.text)
    }

    @Test
    fun `a save over a changed file keeps the edit and the next one replaces it`() = runTest {
        val t = mcpSession()
        val vm = form(t, "project:postgres")
        vm.edit { it.copy(command = "bunx") }
        t.mcp.save("storefront", vm.draft.copy(command = "pnpm").input)
        vm.write(resources, leaving = true)
        t.settle()
        assertEquals(McpServersStore.EDIT_KEPT, t.toast?.text)
        assertTrue(t.toast?.failed == true)
        assertFalse(vm.uiState.value.closed)
        assertEquals("bunx", vm.draft.command)
        assertEquals("pnpm", vm.draft.original?.command)
        vm.write(resources, leaving = true)
        t.settle()
        assertEquals("Saved postgres.", t.toast?.text)
        assertTrue(vm.uiState.value.closed)
    }

    @Test
    fun `saving a server some accounts miss adds it to them`() = runTest {
        val t = mcpSession()
        val vm = form(t, "global:figma")
        assertFalse(vm.draft.isDirty)
        assertTrue(vm.draft.missingAccounts(vm.uiState.value.list))
        vm.write(resources)
        t.settle()
        assertNull(t.row("global:figma").problem)
        assertFalse(vm.draft.missingAccounts(vm.uiState.value.list))
    }

    private fun TestScope.newForm(t: TestSession): McpServerFormViewModel {
        val editing = McpEditing.New(McpGroup.Project)
        val vm = McpServerFormViewModel("storefront", SessionKey.Live, editing, t.sessions)
        backgroundScope.launch { vm.uiState.collect {} }
        t.settle()
        return vm
    }

    @Test
    fun `a new server starts with the paste field until something fills it in`() = runTest {
        val t = mcpSession()
        assertTrue(form(t, "project:postgres").uiState.value.filled)
        val vm = newForm(t)
        assertFalse(vm.uiState.value.filled)
        vm.setName("my server")
        assertEquals("my-server", vm.draft.name)
        assertFalse(vm.uiState.value.filled)
        vm.setName("")
        vm.setName("claude mcp add gh -- npx -y gh-mcp")
        assertEquals("gh", vm.draft.name)
        assertEquals("npx", vm.draft.command)
        assertTrue(vm.uiState.value.filled)

        val other = newForm(t)
        other.setCommand("npx -y gh-mcp")
        assertEquals("-y\ngh-mcp", other.draft.args)
        assertFalse(other.uiState.value.filled)
        other.setCommand("""{"mcpServers": {"docs": {"url": "https://a.dev/mcp"}}}""")
        assertEquals("https://a.dev/mcp", other.draft.url)
        assertTrue(other.uiState.value.filled)
    }

    /** A Mac with a Claude agent mid-turn in web, a Codex one at rest in api. */
    private fun TestScope.agentsSession(vararg features: String): Pair<TestSession, FakeSocket> {
        val t = TestSession(this, setOf(SessionStore.Factory(::McpServersStore)))
        val socket = t.connectReady(features = listOf("mcpServers") + features)
        socket.receive(
            """{"t":"projects","projects":[
                {"name":"web","statusEntries":[{"key":"claude_code","value":"Running","paneID":"w1"}]},
                {"name":"api","statusEntries":[{"key":"codex","value":"Done","paneID":"a1"}]},
                {"name":"docs"}]}"""
        )
        t.settle()
        t.mcp.open("web")
        t.settle()
        socket.receive(
            """{"t":"terminals","project":"web","terminals":[
                {"id":"w1","label":"Claude","cli":"claude"},{"id":"w2","label":"Shell"}]}"""
        )
        socket.receive(
            """{"t":"terminals","project":"api","terminals":[
                {"id":"a1","label":"Codex","cli":"codex"}]}"""
        )
        t.settle()
        return t to socket
    }

    private fun globalServer(): McpServerRow = McpServerList.parse(
        Json.parseToJsonElement(
            """{"servers": [{"key": "global:docs", "name": "docs", "group": "global", "agents": [
                 {"agent": "claude", "on": true, "everywhere": false},
                 {"agent": "codex", "on": true, "everywhere": true}]}]}"""
        ).jsonObject
    ).servers.single()

    @Test
    fun `opening the servers reads the tabs a change may reach`() = runTest {
        val (_, socket) = agentsSession("restartAgent")
        val asked = socket.sentOf("terminals").map { it.string("project") }
        assertEquals(setOf("web", "api"), asked.toSet())
    }

    @Test
    fun `removing one offers to restart the agents that run it`() = runTest {
        val (t, socket) = agentsSession("restartAgent")
        val vm = McpServersViewModel("web", SessionKey.Live, t.sessions)
        vm.remove(globalServer(), resources)
        t.settle()
        val reqId = socket.sentOf("mcpServerRemove").single().string("reqId")
        socket.receive("""{"t":"mcpServerRemove","ok":true,"reqId":"$reqId"}""")
        t.settle()
        assertEquals("Removed docs.", t.toast?.text)
        assertEquals(
            "2 agents run it until they restart. One is working and restarts when it finishes.",
            t.toast?.detail
        )
        assertEquals(listOf("Restart 2 agents"), t.buttons)
        t.toast?.actions?.single()?.run?.invoke()
        val sent = socket.sentOf("restartTerminal")
        assertEquals(listOf("w1", "a1"), sent.map { it.string("id") })
        assertTrue(sent.all { it.bool("running") == true })
    }

    @Test
    fun `a Mac on an older lpm says it without the button`() = runTest {
        val (t, socket) = agentsSession("restartTerminal")
        val vm = McpServersViewModel("web", SessionKey.Live, t.sessions)
        vm.setOn(globalServer(), on = true, agent = null, words = resources)
        t.settle()
        val reqId = socket.sentOf("mcpServerEnabled").single().string("reqId")
        socket.receive("""{"t":"mcpServerEnabled","ok":true,"reqId":"$reqId"}""")
        t.settle()
        assertEquals("docs is on in this project.", t.toast?.text)
        assertEquals(
            "Claude Code uses it once it restarts. " +
                "It's working now, so it restarts when it finishes.",
            t.toast?.detail
        )
        assertEquals(emptyList<String>(), t.buttons)
    }
}
