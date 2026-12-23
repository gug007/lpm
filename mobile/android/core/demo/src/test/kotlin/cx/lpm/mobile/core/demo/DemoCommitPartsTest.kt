package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.CommitFileChanges
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The demo Mac commits what was picked of a file and keeps the rest uncommitted. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoCommitPartsTest {
    private val form = "components/CheckoutForm.tsx"

    private fun DemoHarness.parts(path: String): Dict =
        exchange(1.0, "gitFileParts", "project" to "storefront", "path" to path, "reqId" to "a")
            .single("gitFileParts")

    private fun DemoHarness.commit(stamp: String?): Dict = exchange(
        2.0,
        "gitCommit",
        "project" to "storefront",
        "message" to "m",
        "files" to listOf("README.md"),
        "parts" to listOf(mapOf("path" to form, "stamp" to stamp, "parts" to listOf(0)))
    ).single("gitCommit")

    @Test
    fun aPickedChangeGoesInAndTheRestStays() = runTest {
        val demo = DemoHarness(this)
        val read = demo.parts(form)
        assertEquals("a", read.string("reqId"))
        val file = read.sub("file")
        val changes = CommitFileChanges.changes(file.string("diff")!!)
        assertEquals(changes.size, file.int("parts"))
        assertTrue(changes.size > 3)
        assertNull("an added file only goes in whole", demo.parts("lib/payments.ts").dict("file"))

        assertEquals(true, demo.commit(file.string("stamp")).bool("ok"))
        assertEquals(
            listOf(form, "app/checkout/page.tsx", "lib/payments.ts"),
            demo.server.world.git["storefront"]?.files?.map { it.path }
        )
        val left = CommitFileChanges.changes(demo.parts(form).sub("file").string("diff")!!)
        assertEquals(changes.drop(1).map { it.added }, left.map { it.added })
        assertEquals(changes.drop(1).map { it.newStart }, left.map { it.newStart })
        assertEquals(changes[1].newStart, left.first().oldStart)

        // The same picks again are for a file that has moved on.
        assertEquals(
            "$form changed after you picked its changes. Check it again.",
            demo.commit(file.string("stamp")).string("error")
        )
    }
}
