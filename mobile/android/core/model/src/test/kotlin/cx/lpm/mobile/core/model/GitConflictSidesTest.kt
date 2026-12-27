package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The two versions of a conflicted file, called by their branches. */
class GitConflictSidesTest {
    private fun shorts(source: String, target: String): List<String> {
        val sides = GitConflictSides.of(source, "", rebasing = false, into = target)
        return listOf(sides.keep.short, sides.take.short)
    }

    @Test
    fun `the sides go by the last part of their branches`() {
        assertEquals(listOf("billing-flow", "main"), shorts("main", "feat/billing-flow"))
        assertEquals(
            GitConflictSides(
                GitConflictSides.Name(
                    GitConflictSide.Ours,
                    "feat/billing-flow",
                    "billing-flow"
                ),
                GitConflictSides.Name(GitConflictSide.Theirs, "main", "main")
            ),
            GitConflictSides.of("main", "", rebasing = false, into = "feat/billing-flow")
        )
    }

    @Test
    fun `they stay apart when both end the same`() {
        assertEquals(listOf("main", "origin/main"), shorts("origin/main", "main"))
        assertEquals(listOf("login", "origin/login"), shorts("origin/feat/login", "feat/login"))
        assertEquals(listOf("feat/login", "fix/login"), shorts("fix/login", "feat/login"))
        assertEquals(listOf("local main", "remote main"), shorts("main", "main"))
    }

    @Test
    fun `a long name is cut in its middle`() {
        assertEquals("data-loa…pipeline-v3", shorts("main", "exp/data-loading-pipeline-v3").first())
        assertEquals(listOf("main", "incoming"), shorts("", "main"))
    }

    @Test
    fun `a rebase swaps what git calls them`() {
        val state = GitMergeState(
            merging = false,
            source = "origin/feat",
            files = emptyList(),
            resolving = null,
            rebasing = true,
            branch = "feat"
        )
        val sides = GitConflictSides.of(state, "")
        assertEquals(
            GitConflictSides.Name(GitConflictSide.Theirs, "feat", "feat"),
            sides.keep
        )
        assertEquals(
            GitConflictSides.Name(GitConflictSide.Ours, "origin/feat", "origin/feat"),
            sides.take
        )
        assertTrue(state.open)
    }
}
