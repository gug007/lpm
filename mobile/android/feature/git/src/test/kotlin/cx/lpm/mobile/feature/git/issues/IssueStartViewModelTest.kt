package cx.lpm.mobile.feature.git.issues

import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.NotificationOpens
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.IssueStartPlace
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.git.ReviewStores
import cx.lpm.mobile.feature.git.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class IssueStartViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val issue = RepoIssue(
        number = 45,
        title = "Cart badge keeps the old count after checkout",
        labels = emptyList(),
        branch = "45-cart-badge-keeps-the-old-count-after-checkout",
        url = "https://github.com/example/storefront/issues/45"
    )

    private fun TestScope.demo() = TestSession(
        this,
        ReviewStores + SessionStore.Factory(::AgentLaunchStore)
    ).apply {
        enterDemo()
        settle()
    }

    private fun TestScope.sheet(t: TestSession): IssueStartViewModel {
        val vm = IssueStartViewModel(
            "storefront",
            SessionKey.Live,
            issue,
            t.sessions,
            t.prefs,
            NotificationOpens()
        )
        keepCollecting(vm.uiState)
        t.settle()
        return vm
    }

    @Test
    fun `a worktree starts from the branch the project is on until another is picked`() = runTest {
        val vm = sheet(demo())
        val state = vm.uiState.value
        assertTrue(state.picksStart)
        assertNull(state.form.from)
        assertEquals("feat/checkout-redesign", state.start?.branch)
        assertEquals(
            listOf("feat/checkout-redesign", "main", "origin/main", "fix/cart-badge"),
            state.start?.choices?.map { it.id }
        )
        vm.setPlace(IssueStartPlace.Here)
        assertFalse(vm.uiState.value.picksStart)
    }

    @Test
    fun `the branch picked goes with the request, and the copy keeps the issue's link`() = runTest {
        val t = demo()
        val vm = sheet(t)
        vm.startFrom(vm.uiState.value.start!!.choices.first { it.id == "origin/main" })
        var started: String? = null
        vm.start { started = it }
        t.settle(START_MS)
        val copy = t.store<ProjectsStore>().state.value.project(started!!)!!
        assertEquals("#45 ${issue.title}", copy.label)
        assertEquals(issue.url, copy.about)
    }

    @Test
    fun `a branch that is gone by then says so and keeps what was typed`() = runTest {
        val t = demo()
        val vm = sheet(t)
        vm.setPrompt("Only the badge")
        vm.startFrom(GitBranch("gone", "", ""))
        vm.start {}
        t.settle(START_MS)
        val form = vm.uiState.value.form
        assertEquals("This project has no branch called gone.", form.startError)
        assertEquals("Only the badge", form.prompt)

        vm.setPlace(IssueStartPlace.Here)
        var started: String? = null
        vm.start { started = it }
        t.settle(START_MS)
        assertEquals("storefront", started)
    }
}

private const val START_MS = 5_000L
