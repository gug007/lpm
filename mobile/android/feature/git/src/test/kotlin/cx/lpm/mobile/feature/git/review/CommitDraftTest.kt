package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.PendingCommit
import cx.lpm.mobile.core.model.CommitCarry
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.feature.git.data.CommitDraft
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What goes in a commit, down to some changes of a file, and what a new look at it does. */
class CommitDraftTest {
    private fun read(tax: String = "+new tax", stamp: String = "1"): CommitFileChanges {
        val diff = "@@ -1,5 +1,5 @@\n-old total\n+new total\n a\n-old tax\n$tax\n b\n-c\n+d"
        return CommitFileChanges(stamp, CommitFileChanges.changes(diff))
    }

    private val files = listOf("a.ts", "billing.ts").map {
        GitFile(it, "modified", staged = false, stamp = "1")
    }

    @Test
    fun `the typed message comes back until the Mac's is edited`() {
        val first = CommitDraft(message = "wip").take("feat: plans")
        assertEquals("wip", first.replaced)
        val second = first.take("feat: add plans")
        assertEquals("a draft nobody edited isn't worth keeping", "wip", second.replaced)
        val edited = second.copy(message = "feat: add plans!")
        assertNull(edited.replaced)
        val third = edited.take("feat: third")
        assertEquals("feat: add plans!", third.replaced)
        assertEquals("feat: add plans!", third.putBack().message)
        assertNull(third.putBack().replaced)
        assertNull("nothing typed", CommitDraft(message = "  ").take("feat: x").replaced)
    }

    @Test
    fun `ticks make a file part of the commit`() {
        val picked = CommitDraft().toggleChange("billing.ts", read(), 1)
        assertTrue(picked.inPart("billing.ts"))
        assertEquals("2 of 3 changes", picked.picks["billing.ts"]?.leftText)
        assertFalse(picked.isEmpty)
        val (whole, picks) = picked.contents(files)
        assertEquals(listOf("a.ts"), whole)
        assertEquals(listOf("billing.ts"), picks.map { it.path })
        assertEquals(DraftChip(null, emptyList(), listOf("billing.ts")), draftChip(picked, files))
    }

    @Test
    fun `the file's own checkmark takes all of it, then leaves it out`() {
        val all = CommitDraft().toggleChange("billing.ts", read(), 1).toggle("billing.ts")
        assertTrue(all.isEmpty)
        val out = all.toggle("billing.ts")
        assertFalse(out.includes("billing.ts"))
        val one = out.toggleChange("billing.ts", read(), 2)
        assertEquals(setOf(2), one.picks["billing.ts"]?.ticked)
        val none = one.toggleChange("billing.ts", read(), 2)
        assertFalse(none.includes("billing.ts"))
        assertNull(none.picks["billing.ts"])
    }

    @Test
    fun `the ticks stay on their changes and say when one is gone`() {
        val draft = CommitDraft().toggleChange("billing.ts", read(), 0)
        val edited = read("+new tax;", "2")
        val formatted = draft.follow("billing.ts", edited, CommitCarry.Place)
        assertEquals(setOf(1, 2), formatted.picks["billing.ts"]?.ticked)
        assertTrue(formatted.moved.isEmpty())

        val moved = draft.follow("billing.ts", edited, CommitCarry.Text)
        assertEquals(setOf(2), moved.picks["billing.ts"]?.ticked)
        assertEquals(setOf("billing.ts"), moved.moved)
        assertTrue(moved.lookedAt("billing.ts").moved.isEmpty())

        val whole = moved.lookedAt("billing.ts").follow("billing.ts", null, CommitCarry.Text)
        assertFalse(whole.includes("billing.ts"))
        assertEquals(setOf("billing.ts"), whole.moved)
    }

    @Test
    fun `a stopped commit never goes again with less than was asked`() {
        val pick = CommitPick("billing.ts", "1", setOf(1), read().changes)
        val stopped = PendingCommit("fix: tax", listOf("a.ts"), push = true, listOf(pick))
        assertEquals(listOf("a.ts", "billing.ts"), stopped.paths)
        val edited = read("+new tax;", "2")
        assertEquals(
            "2",
            stopped.carried("billing.ts", edited, CommitCarry.Place)?.picks?.single()?.stamp
        )
        assertNull(stopped.carried("billing.ts", edited, CommitCarry.Text))
        assertNull(stopped.carried("billing.ts", null, CommitCarry.Place))
        assertEquals(stopped, stopped.carried("a.ts", null, CommitCarry.Text))
    }
}
