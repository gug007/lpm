package cx.lpm.mobile.feature.projects.remove

import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.feature.projects.gitFile
import cx.lpm.mobile.feature.projects.gitSnapshot
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CopyRemovalTest {
    @Test
    fun `changes, untracked files and unpushed commits are the work only the copy has`() {
        val s = gitSnapshot(
            files = listOf(
                gitFile("a.ts", "modified", staged = true),
                gitFile("a.ts", "modified"),
                gitFile("b.ts", "deleted"),
                gitFile("new.txt", "untracked")
            ),
            ahead = 3
        )
        assertEquals(
            listOf(
                UnsavedWork.Changed(listOf("a.ts", "b.ts")),
                UnsavedWork.Untracked(listOf("new.txt")),
                UnsavedWork.NotPushed(3)
            ),
            unsavedWork(s)
        )
    }

    @Test
    fun `without an upstream the commits count against the default branch`() {
        assertEquals(
            listOf(UnsavedWork.NotOnDefault(2, "main")),
            unsavedWork(gitSnapshot(hasUpstream = false, ahead = 5, aheadOfDefault = 2))
        )
        assertEquals(emptyList<UnsavedWork>(), unsavedWork(gitSnapshot(hasUpstream = false)))
        assertEquals(emptyList<UnsavedWork>(), unsavedWork(gitSnapshot(isRepo = false, ahead = 1)))
    }

    @Test
    fun `a Mac that counts the commits nothing else has is taken at its word`() {
        val pushedElsewhere = gitSnapshot(ahead = 2, onlyHere = OnlyHere(commits = 0, offHead = 0))
        assertEquals(emptyList<UnsavedWork>(), unsavedWork(pushedElsewhere))
        val s = gitSnapshot(onlyHere = OnlyHere(commits = 3, offHead = 1))
        assertEquals(listOf(UnsavedWork.NowhereElse(3)), unsavedWork(s))
        assertEquals(listOf(UnsavedWork.NowhereElse(1)), unsavedWork(s, merged = true))
    }

    @Test
    fun `ignored files of its own come before its stashes, and Git's review hasn't got them`() {
        val s = gitSnapshot(onlyHere = OnlyHere(0, 0, stashes = 1, ignored = listOf(".env")))
        val work = unsavedWork(s, original = "shop")
        assertEquals(
            listOf(UnsavedWork.Ignored(listOf(".env"), "shop"), UnsavedWork.Stashes(1)),
            work
        )
        assertFalse(work.any { it.reviewable })
    }

    @Test
    fun `a kept branch takes its commits off the warning`() {
        val look = gitSnapshot(
            files = listOf(gitFile("x.ts", "modified")),
            onlyHere = OnlyHere(3, 0, head = "abc", branch = "lpm/a", offBranch = 1)
        )
        fun copy(pr: PullRequestCheck, keeps: Boolean = false) = CopyRemoval(
            project("a", parent = "shop"),
            look,
            pullRequest = pr,
            keepsBranch = keeps
        )
        val none = PullRequestCheck.Answered(null)
        val merged = PullRequestCheck.Answered(MergedCopy("a", 41, clean = true, isGitLab = false))
        assertTrue(copy(none).keepsBranchByItself)
        assertFalse(copy(merged).keepsBranchByItself)
        assertEquals(
            listOf(UnsavedWork.Changed(listOf("x.ts")), UnsavedWork.NowhereElse(1)),
            copy(none, keeps = true).lost
        )
    }

    @Test
    fun `a worktree's branch is named as lpm makes it`() {
        assertEquals("lpm/storefront-2", worktreeBranchName("storefront 2"))
        assertEquals("lpm/a-b_c", worktreeBranchName("--a..b_c--"))
        assertEquals("lpm/caf", worktreeBranchName("café"))
        assertEquals("lpm/worktree", worktreeBranchName("✨"))
    }
}
