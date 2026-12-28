package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** iOS `CopyWorkTests`: a copy's setup, and merging it into its original. */
class CopyMergeTest {
    private val two = CopyMerge(into = "main", commits = 2, uncommitted = 0, open = false)

    private fun project(rest: String) =
        Project.parse(Json.parseToJsonElement("""{"name":"a"$rest}""").jsonObject)

    @Test
    fun `it says what moves and what stays`() {
        assertEquals("2 commits", two.note)
        assertEquals("Up to date", two.copy(commits = 0).note)
        assertEquals(
            """
            1 commit from this copy goes into main, the branch shop is on.

            3 files with changes that aren't committed stay in the copy only.
            """.trimIndent(),
            two.copy(commits = 1, uncommitted = 3).question("shop", "copy")
        )
        assertEquals(
            "2 commits from this worktree go into shop.",
            two.copy(into = "").question("shop", "worktree")
        )
        assertEquals(
            "shop is in the middle of another merge. Finish or abort that one first.",
            two.copy(open = true).question("shop", "copy")
        )
    }

    @Test
    fun `a reply without a count says nothing`() {
        assertNull(CopyMerge.parse(Json.parseToJsonElement("{}").jsonObject))
        assertEquals(
            CopyMerge(into = "", commits = 1, uncommitted = 0, open = false),
            CopyMerge.parse(Json.parseToJsonElement("""{"commits":1}""").jsonObject)
        )
    }

    @Test
    fun `Start waits only while a copy is being set up`() {
        val setup = ""","setup":{"command":"npm ci","startedAt":1}"""
        assertEquals(CopySetup("npm ci", 1), project(setup).setup)
        assertTrue(project(setup).startWaits)
        assertFalse("what runs can be stopped", project("""$setup,"running":true""").startWaits)
        assertFalse(project("").startWaits)
    }
}
