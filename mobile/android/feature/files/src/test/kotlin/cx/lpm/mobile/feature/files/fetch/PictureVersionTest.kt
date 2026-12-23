package cx.lpm.mobile.feature.files.fetch

import cx.lpm.mobile.core.data.session.MacPicture
import cx.lpm.mobile.core.model.ChangedPicture
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import java.io.File
import kotlinx.coroutines.async
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class PictureVersionTest {
    private val logo =
        ChangedPicture("storefront", "logo.png", "modified", null, PictureReview.Working)

    @Test
    fun `a version is read whole, and nothing of it is left behind`() = runTest {
        val h = FetchHarness(this)
        val bytes = ByteArray(300_000) { (it % 7).toByte() }
        val read = async { h.fetches.version(logo, ChangedPicture.Side.Old) }
        h.settle()
        h.serve(bytes)
        h.settle()
        val shown = read.await() as MacPicture.Read
        h.settle()
        assertArrayEquals(bytes, shown.bytes)
        assertEquals(1L, shown.stamp)
        assertEquals(setOf("old"), h.requests.map { it.obj("git")?.string("side") }.toSet())
        assertEquals(listOf<File>(), h.root.walk().filter(File::isFile).toList())
    }

    @Test
    fun `a version that isn't there isn't a failure`() = runTest {
        val h = FetchHarness(this)
        val old = async { h.fetches.version(logo, ChangedPicture.Side.Old) }
        val new = async { h.fetches.version(logo, ChangedPicture.Side.New) }
        h.settle()
        h.replyError(h.requests[0], "There's no such version of this picture.", missing = true)
        h.replyError(h.requests[1], "Too large to show here (12 MB)")
        assertEquals(MacPicture.Absent, old.await())
        assertEquals(MacPicture.Failed("Too large to show here (12 MB)"), new.await())
    }
}
