package cx.lpm.mobile.core.web

import android.net.Uri
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ActionPageFilesTest {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val reads = mutableListOf<Pair<String, String>>()
    private val files = ActionPageFiles(scope).apply { token = "t1" }

    @After
    fun tearDown() = scope.cancel()

    private fun file(path: String) = Uri.parse(ActionPageFiles.BASE + path)

    @Test
    fun servesTheFileTheMacSendsFromBesideThePage() {
        files.reader = PageFileReader { page, path ->
            synchronized(reads) { reads += page to path }
            byteArrayOf(1, 2, 3).inputStream()
        }
        val response = files.intercept(file("stories/a%20b/tale.mp3"))!!
        assertEquals(200, response.statusCode)
        assertEquals("audio/mpeg", response.mimeType)
        assertNull(response.encoding)
        assertEquals(listOf(1, 2, 3), response.data.readBytes().map(Byte::toInt))
        assertEquals(listOf("t1" to "stories/a b/tale.mp3"), reads)
        assertEquals("utf-8", files.intercept(file("app.js"))!!.encoding)
    }

    @Test
    fun aMissingOrFailedReadIs404() {
        files.reader = PageFileReader { _, _ -> null }
        assertEquals(404, files.intercept(file("a.png"))!!.statusCode)
        files.reader = PageFileReader { _, _ -> throw IOException("link down") }
        assertEquals(404, files.intercept(file("a.png"))!!.statusCode)
        files.token = null
        files.reader = PageFileReader { _, _ -> error("not called") }
        assertEquals(404, files.intercept(file("a.png"))!!.statusCode)
    }

    @Test
    fun otherAddressesGoToTheWeb() {
        files.reader = PageFileReader { _, _ -> error("not called") }
        assertNull(files.intercept(Uri.parse("https://cdn.example.com/lib.js")))
        assertNull(files.intercept(Uri.parse("http://lpm-page.localhost/a.png")))
        assertNull(files.intercept(Uri.parse("https://lpm-page.localhost:8080/a.png")))
    }
}
