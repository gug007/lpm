package cx.lpm.mobile.core.model

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WorktreeStartTest {
    private fun branch(name: String, remote: String = "", behind: Int = 0) =
        GitBranch(name, "", remote, behind)

    private fun start(
        on: String,
        branches: List<GitBranch>,
        detached: Boolean = false,
        behind: Int = 0
    ) = WorktreeStart(
        GitSnapshot.parse(
            buildJsonObject {
                put("branch", on)
                put("detached", detached)
                put("behind", behind)
                put("defaultBranch", "main")
            }
        ),
        branches
    )

    private fun WorktreeStart.said(from: GitBranch?) =
        line(from).let { it.text + it.behind + it.rest }

    @Test
    fun `origin's branch is offered where the one picked is behind it`() {
        val main = branch("main", behind = 1)
        val on = start("main", listOf(main), behind = 1)
        val origins = on.line(null).latest!!
        assertEquals("origin/main", origins.id)
        assertEquals("1 behind origin", on.line(null).behind)
        assertNull(on.line(origins).latest)
        val feat = branch("feat/billing", behind = 2)
        assertEquals("origin/main", start("feat/billing", listOf(feat, main)).line(main).latest?.id)
        assertEquals(
            "The branch you're on, 2 behind origin, so its commits come along. " +
                "Pick main for separate work.",
            start("feat/billing", listOf(feat, main)).said(null)
        )
        assertNull(start("main", listOf(branch("main")), behind = 2).line(null).latest)
    }

    @Test
    fun `it leads with yours and the default one, and offers origin's where it is ahead`() {
        val listed = listOf(
            branch("fix/cart"),
            branch("theirs", remote = "origin"),
            branch("main", behind = 3),
            branch("feat/billing")
        )
        assertEquals(
            listOf("feat/billing", "main", "origin/main", "fix/cart", "origin/theirs"),
            start("feat/billing", listed).choices.map { it.id }
        )
        val both = listOf(branch("main", behind = 3), branch("main", remote = "origin"))
        assertEquals(listOf("main", "origin/main"), start("main", both).choices.map { it.id })
    }

    @Test
    fun `the branch you're on is nothing picked`() {
        val on = start("main", listOf(branch("main")))
        val origins = branch("main", remote = "origin")
        assertNull(on.from(branch("main")))
        assertEquals(origins, on.from(origins))
        assertTrue(on.isPicked(branch("main"), from = null))
        assertFalse(on.isPicked(branch("main"), from = origins))
        val detached = start("main", listOf(branch("main")), detached = true)
        assertEquals("main", detached.from(branch("main"))?.id)
    }

    @Test
    fun `it says what comes along from where the project is`() {
        val main = listOf(branch("main"))
        assertEquals(
            "Nothing is committed here yet, and a worktree needs a commit to start from.",
            start("main", emptyList()).said(null)
        )
        assertEquals("The branch you're on.", start("main", main).said(null))
        assertEquals(
            "The branch you're on, 2 behind origin.",
            start("main", main, behind = 2).said(null)
        )
        assertEquals(
            "The branch you're on, so its commits come along. Pick main for separate work.",
            start("feat/billing", main + branch("feat/billing")).said(null)
        )
        assertEquals(
            "The commit you're on, which is on no branch. Pick main for separate work.",
            start("4f1c2ab", main, detached = true).said(null)
        )
    }

    @Test
    fun `it says where a picked branch starts it`() {
        val on = start("feat/billing", listOf(branch("main")))
        assertEquals(
            "Starts from main's last commit, not from feat/billing.",
            on.said(branch("main"))
        )
        assertEquals(
            "Starts from main's last commit here, 3 behind origin/main.",
            on.said(branch("main", behind = 3))
        )
        assertEquals(
            "Starts from the last commit fetched from origin, not from the commit you're on.",
            start("4f1c2ab", listOf(branch("main")), detached = true)
                .said(branch("main", remote = "origin"))
        )
    }
}
