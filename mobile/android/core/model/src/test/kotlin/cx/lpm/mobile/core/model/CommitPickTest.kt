package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A file read as its separate changes, and the ticks kept on them. */
class CommitPickTest {
    private val diff = """
        diff --git a/billing.ts b/billing.ts
        --- a/billing.ts
        +++ b/billing.ts
        @@ -13,9 +13,10 @@ export function total() {
         a
         b
        -old total
        +new total
        +rounded
         c
         d
        -old tax
        +new tax
         e
         f
         g
        @@ -40,2 +41,1 @@
         y
        -gone
        \ No newline at end of file
    """.trimIndent()

    private fun read(diff: String, parts: Int, stamp: String = "1"): CommitFileChanges? =
        CommitFileChanges.parse(
            JsonObject(
                mapOf(
                    "stamp" to JsonPrimitive(stamp),
                    "diff" to JsonPrimitive(diff),
                    "parts" to JsonPrimitive(parts),
                    "modeChanged" to JsonPrimitive(false)
                )
            )
        )

    private fun file(diff: String, stamp: String = "1") = checkNotNull(read(diff, 3, stamp))

    @Test
    fun readsEachChangeWithTheLinesAroundIt() {
        val changes = file(diff).changes
        assertEquals(listOf(15, 19, 42), changes.map { it.newStart })
        assertEquals(listOf(15, 18, 41), changes.map { it.oldStart })
        assertEquals(
            listOf(listOf("old total"), listOf("old tax"), listOf("gone")),
            changes.map { it.removed }
        )
        assertEquals(
            listOf(listOf("new total", "rounded"), listOf("new tax"), emptyList()),
            changes.map { it.added }
        )
        assertEquals(listOf("a", "b"), changes[0].before)
        assertEquals(listOf("c", "d"), changes[0].after)
        assertEquals(listOf("c", "d"), changes[1].before)
        assertEquals(listOf("e", "f"), changes[1].after)
        assertEquals(
            "@@ -16,5 +17,5 @@\n c\n d\n-old tax\n+new tax\n e\n f",
            changes[1].diff
        )
    }

    @Test
    fun windowsLineEndingsAndLinesThatLookLikeHeadersCountTheSame() {
        assertEquals(3, read(diff.replace("\n", "\r\n"), 3)?.changes?.size)
        val sql = "--- a/q.sql\n+++ b/q.sql\n@@ -1,4 +1,3 @@\n--- a note\n x\n-- two\n+++ b\n y"
        assertEquals(
            listOf(listOf("-- a note"), listOf("- two")),
            CommitFileChanges.changes(sql).map { it.removed }
        )
    }

    @Test
    fun aFileThatSplitsAnotherWayOnlyGoesInWhole() {
        assertNull(read(diff, 2))
        assertNull(CommitFileChanges.parse(null))
    }

    @Test
    fun theTicksStayOnTheirChanges() {
        val pick = CommitPick("billing.ts", "1", setOf(1, 2), file(diff).changes)
        assertTrue(pick.leavesSome)
        assertEquals("2 of 3 changes", pick.leftText)
        assertEquals(1, pick.added)
        assertEquals(2, pick.removed)

        val more = pick.carried(
            file(diff.replace("+rounded", "+rounded up"), "2"),
            CommitCarry.Text
        )
        assertFalse(more.lost)
        assertEquals(setOf(1, 2), more.pick.ticked)
        assertEquals("2", more.pick.stamp)

        val retyped = file(diff.replace("+new tax", "+new tax;"), "3")
        val formatted = pick.carried(retyped, CommitCarry.Place)
        assertFalse(formatted.lost)
        assertEquals(setOf(1, 2), formatted.pick.ticked)
        val edited = pick.carried(retyped, CommitCarry.Text)
        assertTrue(edited.lost)
        assertEquals(setOf(2), edited.pick.ticked)
    }

    @Test
    fun aFileIsAllInOrAllOutUntilSomethingInItIsPicked() {
        val file = file(diff)
        assertEquals(setOf(0, 1, 2), file.ticked(null, included = true))
        assertEquals(emptySet<Int>(), file.ticked(null, included = false))
        val pick = CommitPick("billing.ts", "1", setOf(2), file.changes)
        assertEquals(setOf(2), file.ticked(pick, included = true))
    }
}
