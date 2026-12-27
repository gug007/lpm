package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class GitBranchPullTest {
    private val pull = GitBranchPull(
        "feat/x",
        42,
        "https://github.com/a/b/pull/42",
        "Two steps",
        GitBranchPull.State.Open
    )

    @Test
    fun `a pull request says how it stands`() {
        assertEquals("Open pull request #42: Two steps", pull.spoken)
        assertEquals(
            "Merged pull request #42: Two steps (also #31, #7)",
            pull.copy(state = GitBranchPull.State.Merged, others = listOf(31, 7)).spoken
        )
        assertEquals(
            "Open merge request !42: Two steps (also !9)",
            pull.copy(
                url = "https://gitlab.com/a/b/-/merge_requests/42",
                others = listOf(9)
            ).spoken
        )
    }

    @Test
    fun `the number is read from a pull request's address`() {
        assertEquals(43, pullRequestNumber("https://github.com/demo/storefront/pull/43"))
        assertEquals(7, pullRequestNumber("https://gitlab.com/a/b/-/merge_requests/7"))
        assertEquals(null, pullRequestNumber("https://github.com/a/b"))
    }

    @Test
    fun `agents are joined as a sentence says them`() {
        assertEquals("", joinedWords(emptyList()))
        assertEquals("Claude Code", joinedWords(listOf("Claude Code")))
        assertEquals("a, b and c", joinedWords(listOf("a", "b", "c")))
    }
}
