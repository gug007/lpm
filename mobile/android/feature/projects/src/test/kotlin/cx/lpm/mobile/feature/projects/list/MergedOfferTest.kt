package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.git.GitChecksStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.GitMergeMethod
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.remove.PullRequestCheck
import cx.lpm.mobile.feature.projects.remove.RemoveCopiesViewModel
import cx.lpm.mobile.feature.projects.remove.UnsavedWork
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class MergedOfferTest {
    @get:Rule
    val main = MainDispatcherRule()

    @Test
    fun `a copy merged from the phone is offered, and removing it ends the offer`() = runTest {
        val t = demoSession()
        val vm = ProjectsViewModel(t.session, t.clock, t.device, t.feeds, t.tips, t.prefs)
        backgroundScope.launch { vm.mergedOffer.collect() }
        val projects = t.store<ProjectsStore>()
        fun copies() = projects.state.value.projects.filter { it.parentName == "blog" }

        val before = copies()
        vm.duplicate(
            projects.state.value.project("blog")!!,
            DuplicateOptions(excludeUncommitted = true)
        )
        t.settle(MERGE_MS)
        val copy = (copies() - before.toSet()).single()
        vm.askMergedCopies()
        t.settle()
        assertNull(vm.mergedOffer.value)

        t.store<GitStore>().createPr(
            copy.name,
            "Fix the feed",
            "",
            draft = false,
            closeIssue = null
        )
        t.settle(MERGE_MS)
        val checks = t.store<GitChecksStore>()
        checks.load(copy.name)
        t.settle(MERGE_MS)
        checks.merge(copy.name, GitMergeMethod.SQUASH, deleteBranch = false)
        t.settle(MERGE_MS)
        val offer = vm.mergedOffer.value!!
        assertEquals(listOf(copy.name), offer.copies.map { it.name })
        assertEquals("blog", offer.original)

        val question = RemoveCopiesViewModel(
            SessionKey.Live,
            offer.copies.map { it.name },
            merged = true,
            t.sessions
        )
        keepCollecting(question.uiState)
        fun going() = question.uiState.value.copies.single()
        t.settle(0)
        assertTrue(going().checking)
        t.settle(MERGE_MS)
        assertEquals(1, going().snapshot?.onlyHere?.headCommits)
        assertEquals(42, (going().pullRequest as PullRequestCheck.Answered).merged?.number)
        assertEquals(emptyList<UnsavedWork>(), going().lost)

        question.remove()
        t.settle()
        assertNull(vm.mergedOffer.value)
        assertTrue(copies().none { it.name == copy.name })
    }
}

private const val MERGE_MS = 5_000L
