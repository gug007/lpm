package cx.lpm.mobile.feature.commands.mcp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.commands.McpServersStore
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.commands.settle
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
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
        vm.setOn(t.row("global:context7"), on = false, agent = null, say = resources::switched)
        t.settle()
        assertEquals("context7 is off in Claude Code here.", t.toast?.text)
        val action = t.toast?.action
        assertEquals("Turn off in Codex too", action?.label)
        action?.run?.invoke()
        t.settle()
        assertEquals(
            "context7 is off in Codex in every project. Restart agents to pick it up.",
            t.toast?.text
        )
        assertNull(t.toast?.action)
        assertFalse(t.row("global:context7").agents.any { it.on })
    }

    @Test
    fun `saving on the way out closes the form and a plain save keeps it open`() = runTest {
        val t = mcpSession()
        val vm = form(t, "project:postgres")
        vm.edit { it.copy(command = "bunx") }
        vm.write("Saved")
        t.settle()
        assertFalse(vm.uiState.value.closed)
        assertFalse(vm.draft.isDirty)
        vm.edit { it.copy(command = "npx") }
        vm.write("Saved", leaving = true)
        t.settle()
        assertTrue(vm.uiState.value.closed)
        assertEquals("Saved", t.toast?.text)
    }

    @Test
    fun `a save over a changed file keeps the edit and the next one replaces it`() = runTest {
        val t = mcpSession()
        val vm = form(t, "project:postgres")
        vm.edit { it.copy(command = "bunx") }
        t.mcp.save("storefront", vm.draft.copy(command = "pnpm").input)
        vm.write("Saved", leaving = true)
        t.settle()
        assertEquals(McpServersStore.EDIT_KEPT, t.toast?.text)
        assertTrue(t.toast?.failed == true)
        assertFalse(vm.uiState.value.closed)
        assertEquals("bunx", vm.draft.command)
        assertEquals("pnpm", vm.draft.original?.command)
        vm.write("Saved", leaving = true)
        t.settle()
        assertEquals("Saved", t.toast?.text)
        assertTrue(vm.uiState.value.closed)
    }

    @Test
    fun `saving a server some accounts miss adds it to them`() = runTest {
        val t = mcpSession()
        val vm = form(t, "global:figma")
        assertFalse(vm.draft.isDirty)
        assertTrue(vm.draft.missingAccounts(vm.uiState.value.list))
        vm.write("Saved")
        t.settle()
        assertNull(t.row("global:figma").problem)
        assertFalse(vm.draft.missingAccounts(vm.uiState.value.list))
    }
}
