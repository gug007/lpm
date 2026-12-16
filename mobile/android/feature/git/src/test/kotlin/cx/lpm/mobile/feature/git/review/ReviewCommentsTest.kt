package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.core.ui.diff.DiffLineKind
import cx.lpm.mobile.feature.git.data.ReviewCommentsStore
import cx.lpm.mobile.feature.git.demoSession
import cx.lpm.mobile.feature.git.settle
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Comments on a project's changes: kept on their code, and sent as one message. */
class ReviewCommentsTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val path = "lib/payments.ts"

    private fun TestScope.review(t: TestSession, terminal: String? = null): GitReviewViewModel {
        val vm = GitReviewViewModel(
            GitReviewKey("storefront", terminal = terminal),
            t.sessions,
            t.prefs,
            StandardTestDispatcher(testScheduler)
        )
        keepCollecting(vm.uiState)
        t.store<TerminalsStore>().loadTerminals("storefront")
        vm.appear()
        t.settle()
        return vm
    }

    private fun GitReviewViewModel.block() =
        uiState.value.rows.filterIsInstance<ReviewRow.Block>().first { row ->
            row.path == path && row.block.rows.any { it == DiffLineKind.Added }
        }

    private fun GitReviewViewModel.comment(words: String): ReviewComment {
        val row = block()
        val line = row.parsed.lines.first { it.kind == DiffLineKind.Added }
        val draft = checkNotNull(comment(path, line))
        comments.save(draft, words)
        return draft.comment
    }

    @Test
    fun `a comment shows on its line, in its file's bar and over Commit`() = runTest {
        val t = demoSession()
        val vm = review(t)
        assertNull(vm.uiState.value.comments)
        assertTrue(vm.uiState.value.commentHint)
        val comment = vm.comment("Why 5?")
        t.settle()
        val state = vm.uiState.value
        assertEquals(listOf("Why 5?"), vm.block().comments.map { it.body })
        val bars = state.rows.filterIsInstance<ReviewRow.FileHeader>()
        assertEquals(1, bars.single { it.path == path }.comments)
        assertEquals(1, state.comments?.count)
        assertNotNull(state.comments?.target)
        assertFalse(state.commentHint)

        vm.comments.save(vm.comment(comment.copy(body = "Why 5?")), "")
        t.settle()
        assertNull(vm.uiState.value.comments)
    }

    @Test
    fun `a comment whose code went stays at the top of its file`() = runTest {
        val t = demoSession()
        val vm = review(t)
        vm.comment("Why 5?")
        val changed =
            GitDiffResult(diff = "@@ -1,1 +1,1 @@\n-a\n+b", binary = false, truncated = false)
        t.store<GitStore>().applyDiff("storefront", path, changed, null)
        t.settle()
        val loose = vm.uiState.value.rows.filterIsInstance<ReviewRow.LooseComment>()
        assertEquals(listOf(null), loose.map { it.comment.line })
        assertEquals(listOf("Why 5?"), loose.map { it.comment.body })
    }

    @Test
    fun `comments stay until a screen takes the message, and only the last tab gets it`() =
        runTest {
            val t = demoSession()
            val store = t.store<ReviewCommentsStore>()
            val vm = review(t)
            vm.comment("Why 5?")
            t.settle()
            val agents = checkNotNull(vm.uiState.value.comments).agents
            val first = agents.first()
            vm.comments.send(first)
            vm.comments.send(first.copy(id = "other"))
            assertEquals(1, store.state.value.all("storefront").size)
            assertEquals("other", store.state.value.lastSentTo["storefront"])

            t.store<TerminalsStore>().contentShown(first.id)
            assertEquals("taken back", 1, store.state.value.all("storefront").size)
            t.store<TerminalsStore>().contentShown("other")
            assertTrue(store.state.value.all("storefront").isEmpty())
        }
}
