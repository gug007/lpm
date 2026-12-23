package cx.lpm.mobile.feature.projects.prreview

import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.model.PrReviewDraft
import cx.lpm.mobile.core.model.PrVerdict
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test

class PullRequestViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.opened(t: TestSession): PullRequestViewModel {
        val vm = PullRequestViewModel("storefront", 418, SessionKey.Live, t.sessions, t.prefs)
        backgroundScope.launch { vm.uiState.collect() }
        t.settle()
        vm.load()
        t.settle()
        return vm
    }

    @Test
    fun `a review answered after its screen was left doesn't close the next one`() = runTest {
        val t = demoSession()
        val left = opened(t)
        left.setDraft(PrReviewDraft(PrVerdict.APPROVE, ""))
        left.submit()
        t.settle()
        assertEquals(PrVerdict.APPROVE, left.uiState.value.submitted)

        assertNull(opened(t).uiState.value.submitted)
    }

    @Test
    fun `the diffs shown say which commit they're of`() = runTest {
        val vm = opened(demoSession())
        assertNotNull(vm.uiState.value.files)
        assertEquals(vm.uiState.value.pr?.headSha, vm.uiState.value.filesCommit)
        val shown = vm.parsed.first { it.diffs.isNotEmpty() }
        assertEquals(vm.uiState.value.filesCommit, shown.commit)
        // Parsed on a real thread, which would outlive the test's main dispatcher.
        vm.viewModelScope.coroutineContext.job.cancelAndJoin()
    }
}
