package cx.lpm.mobile.feature.terminal.composer

import java.nio.file.Files
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ComposerPicturesTest {
    private val link = FakeLink()
    private val media = FakeMedia(Files.createTempDirectory("composer").toFile())

    @Test
    fun `a prompt's pictures come back as chips in its order, whichever arrives first`() = runTest {
        val store = composer(link, media)
        val first = CompletableDeferred<ByteArray?>()
        val pictures = listOf(first, CompletableDeferred("two".encodeToByteArray()))
        store.addPictures(2) { pictures[it].await() }
        testScheduler.runCurrent()
        assertEquals(2, store.current.attachments.size)
        assertEquals(listOf("b64-two"), link.uploads.map { it.b64 })

        first.complete("one".encodeToByteArray())
        testScheduler.runCurrent()
        val (two, one) = link.uploads
        assertEquals("b64-one", one.b64)
        store.resolveUpload(two.reqId, "/uploads/two.jpg")
        store.resolveUpload(one.reqId, "/uploads/one.jpg")
        store.setText("make the icon smaller")
        assertEquals(
            SendState.Ready("make the icon smaller /uploads/one.jpg /uploads/two.jpg"),
            store.current.sendState
        )
        assertNull(store.current.uploadError)
    }

    @Test
    fun `a picture the Mac can't give drops its chip and says so`() = runTest {
        val store = composer(link, media)
        val pictures = listOf(null, "two".encodeToByteArray())
        store.addPictures(2) { pictures[it] }
        testScheduler.runCurrent()
        assertEquals(1, store.current.attachments.size)
        assertEquals(listOf("b64-two"), link.uploads.map { it.b64 })
        assertEquals("Couldn't add the image.", store.current.uploadError)
    }
}
