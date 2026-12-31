package cx.lpm.mobile.feature.git.pr

import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PendingCommit
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.git.demoSession
import cx.lpm.mobile.feature.git.settle
import kotlinx.coroutines.cancel
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class GitPrViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestSession.viewModel() = GitPrViewModel(
        GitPullRequestKey("storefront"),
        sessions,
        PrDrafts(prefs, clock),
        PrAsDraft(prefs)
    )

    @Test
    fun `the AI drafts the pull request, then Create opens it`() = runTest {
        val t = demoSession()
        val vm = t.viewModel()
        keepCollecting(vm.uiState)
        assertFalse("no title yet", vm.uiState.value.canCreate)

        vm.generate()
        t.settle(0)
        assertTrue(vm.uiState.value.generating)
        assertFalse(vm.uiState.value.canCreate)
        t.settle(2_000)
        val drafted = vm.uiState.value
        assertEquals("Redesign the checkout flow", drafted.title)
        assertTrue(drafted.body.startsWith("## Summary\n- Update `components/CheckoutForm.tsx`"))
        assertTrue(drafted.canCreate)

        vm.setTitle("Checkout redesign")
        vm.create()
        t.settle(0)
        assertTrue(vm.uiState.value.creating)
        t.settle(2_000)
        assertEquals("https://github.com/demo/storefront/pull/43", vm.uiState.value.createdUrl)
        assertNull(vm.uiState.value.error)
    }

    @Test
    fun `a branch started from an issue closes it unless switched off`() = runTest {
        val t = demoSession()
        val vm = t.viewModel()
        keepCollecting(vm.uiState)
        assertNull("not known before the snapshot", vm.uiState.value.issue)

        t.session.store<GitStore>().load("storefront")
        t.settle(1_000)
        assertEquals(38, vm.uiState.value.issue)
        assertTrue(vm.uiState.value.closeIssue)

        vm.setCloseIssue(false)
        t.settle(0)
        assertFalse(vm.uiState.value.closeIssue)
    }

    @Test
    fun `a draft is opened as one, and the next starts on the same choice`() = runTest {
        val t = demoSession()
        val vm = t.viewModel()
        keepCollecting(vm.uiState)
        t.settle(0)
        assertFalse(vm.uiState.value.asDraft)
        vm.setTitle("Checkout redesign")
        vm.setAsDraft(true)
        vm.create()
        t.settle(2_000)
        assertTrue(vm.uiState.value.createdUrl != null)
        val next = t.viewModel()
        keepCollecting(next.uiState)
        t.settle(0)
        assertTrue(next.uiState.value.asDraft)
    }

    @Test
    fun `the note counts the changed files and follows them while the sheet is up`() = runTest {
        val t = demoSession()
        val vm = t.viewModel()
        keepCollecting(vm.uiState)
        vm.setTitle("Checkout redesign")
        vm.appeared()
        t.settle()
        assertEquals(4, vm.uiState.value.uncommitted)

        val git = t.session.store<GitStore>()
        val files = git.state.value.snapshots.getValue("storefront").files.map { it.path }
        t.session.store<GitExtrasStore>()
            .commit("storefront", PendingCommit("feat: checkout", files, push = false))
        t.settle(3_000)
        assertEquals(0, vm.uiState.value.uncommitted)
        assertEquals("kept", "Checkout redesign", vm.uiState.value.title)
        vm.disappeared()
    }

    @Test
    fun `a draft left is there again until it's cleared or opened`() = runTest {
        val t = demoSession()
        t.session.store<GitStore>().load("storefront")
        t.settle()
        fun open() = t.viewModel()
            .also { keepCollecting(it.uiState) }

        val first = open()
        t.settle(0)
        assertNull("nothing kept yet", first.uiState.value.draftAge)
        first.setTitle("Checkout redesign")
        first.setBody("Two steps")
        t.settle(0)
        first.viewModelScope.cancel()

        val back = open()
        t.settle(0)
        assertEquals("Checkout redesign", back.uiState.value.title)
        assertEquals("Two steps", back.uiState.value.body)
        assertNotNull(back.uiState.value.draftAge)
        back.clearDraft()
        t.settle(0)
        assertEquals("", back.uiState.value.title)
        assertNull(back.uiState.value.draftAge)
        back.viewModelScope.cancel()

        val again = open()
        t.settle(0)
        assertEquals("", again.uiState.value.title)
        again.setTitle("Checkout redesign")
        again.create()
        t.settle(3_000)
        assertNotNull(again.uiState.value.createdUrl)
        val after = open()
        t.settle(0)
        assertEquals("", after.uiState.value.title)
    }
}
