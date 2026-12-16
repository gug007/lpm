package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.core.ui.diff.DiffLineKind
import cx.lpm.mobile.feature.git.demoSession
import cx.lpm.mobile.feature.git.settle
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** The gaps in a file's diff on the Changes screen, opened with a tap. */
class DiffGapsTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val path = "components/CheckoutForm.tsx"

    private fun TestScope.review(t: TestSession): GitReviewViewModel {
        val vm = GitReviewViewModel(
            GitReviewKey("storefront"),
            t.sessions,
            t.prefs,
            StandardTestDispatcher(testScheduler)
        )
        keepCollecting(vm.uiState)
        vm.appear()
        t.settle()
        return vm
    }

    private val GitReviewViewModel.gaps
        get() = uiState.value.rows.filterIsInstance<ReviewRow.Gap>().filter { it.path == path }

    private val GitReviewViewModel.numbers
        get() = uiState.value.rows.filterIsInstance<ReviewRow.Block>().filter { it.path == path }
            .flatMap { row -> row.block.lines.map { row.parsed.lines[it.id] } }
            .filter { it.kind != DiffLineKind.Removed }.map { it.newNumber }

    @Test
    fun `every gap in the demo's checkout form opens to the whole file`() = runTest {
        val t = demoSession()
        val vm = review(t)
        assertEquals(listOf(2, 2, 10, null), vm.gaps.map { it.gap.count })
        vm.openGap(vm.gaps[1])
        t.settle(0)
        assertEquals(listOf(2, 10, 3), vm.gaps.map { it.gap.count })
        assertEquals(listOf(null, null, null), vm.gaps.map { it.step })
        repeat(3) {
            vm.openGap(vm.gaps.first())
            t.settle(0)
        }
        assertTrue(vm.gaps.isEmpty())
        assertEquals((1..54).toList<Int?>(), vm.numbers)
    }

    @Test
    fun `a gap whose file moved on says so, and a new diff starts over`() = runTest {
        val t = demoSession()
        val vm = review(t)
        val other = "@@ -3,1 +3,1 @@\n-a\n+b"
        t.store<GitStore>().applyDiff("storefront", path, GitDiffResult(other, false, false), null)
        t.settle(0)
        vm.openGap(vm.gaps.first())
        t.settle(0)
        assertEquals(listOf(true), vm.gaps.map { it.step?.failed })
        assertEquals(listOf<Int?>(3), vm.numbers)
        assertTrue(GitDiffKey("storefront", path) in t.store<GitStore>().state.value.diffs)
    }
}
