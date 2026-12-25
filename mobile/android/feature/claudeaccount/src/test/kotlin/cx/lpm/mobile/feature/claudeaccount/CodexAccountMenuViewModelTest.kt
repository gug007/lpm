package cx.lpm.mobile.feature.claudeaccount

import cx.lpm.mobile.core.data.codex.CodexAccountsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.usage.UsageStore
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CodexAccountMenuViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.demo(): TestSession = TestSession(
        this,
        setOf(SessionStore.Factory(::CodexAccountsStore), SessionStore.Factory(::UsageStore))
    ).apply {
        enterDemo()
        // The accounts are asked for only once `ready` has said the Mac has them.
        settle()
        store<CodexAccountsStore>().load()
        store<UsageStore>().load()
        settle()
    }

    private fun TestSession.settle(millis: Long = 1_000) {
        scheduler.advanceTimeBy(millis)
        scheduler.runCurrent()
    }

    private fun TestScope.menu(t: TestSession, project: String = "storefront") =
        CodexAccountMenuViewModel(project, SessionKey.Live, t.sessions, t.clock).also { vm ->
            backgroundScope.launch { vm.uiState.collect() }
            t.settle()
        }

    private val CodexAccountMenuViewModel.choice get() = uiState.value.project?.codexAccount

    @Test
    fun `the menu lists each login with its current usage`() = runTest {
        val t = demo()
        val state = CodexAccountMenuViewModel("storefront", SessionKey.Live, t.sessions, t.clock)
            .uiState.value
        val accounts = state.accounts!!
        assertEquals(
            listOf("Main login", "Team"),
            accounts.accounts.map { accounts.label(it.id) }
        )
        assertEquals("5h 19% · 7d 96%", state.usage["default"])
        assertEquals("5h 8% · 7d 23%", state.usage["team"])
        assertEquals("96% of weekly limit, resets in 2d 10h", state.limits["default"]?.text)
        assertNull(state.limits["team"])
    }

    @Test
    fun `an original on the main login has no account of its own`() = runTest {
        val t = demo()
        val vm = menu(t)
        assertFalse(vm.pick(""))

        assertTrue(vm.pick("team"))
        assertEquals("team", vm.choice)
        t.settle()
        assertEquals("team", vm.choice)
        assertFalse(vm.pick("team"))

        assertTrue(vm.pick(""))
        assertNull(vm.choice)
        t.settle()
        assertNull(vm.choice)
    }

    @Test
    fun `a copy tells the main login from following its parent`() = runTest {
        val t = demo()
        t.store<CodexAccountsStore>().setCodexAccount("storefront", "team")
        val projects = t.store<ProjectsStore>()
        projects.duplicateProject(
            projects.state.value.project("storefront")!!,
            DuplicateOptions()
        )
        t.settle(3_000)
        val vm = menu(t, project = "storefront-2")
        assertEquals("team", vm.uiState.value.parentAccount)
        assertFalse(vm.pick(null))

        assertTrue(vm.pick(""))
        t.settle()
        assertEquals("", vm.choice)

        assertTrue(vm.pick(null))
        t.settle()
        assertNull(vm.choice)
    }
}
