package cx.lpm.mobile.core.ui.media

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.MacFileBytes
import cx.lpm.mobile.core.model.MediaFile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancel
import org.junit.Assert.assertEquals
import org.junit.Test

class ConversationMediaPicturesTest {
    private val read = mutableListOf<String>()
    private val files = object : MacFileBytes {
        override fun wire(client: LpmClient) = Unit

        override fun reset() = Unit

        override suspend fun read(project: String, path: String): ByteArray? {
            read += path
            awaitCancellation()
        }
    }

    @Test
    fun `a picture is fetched once, and again once its file is written again`() {
        val scope = CoroutineScope(Dispatchers.Unconfined)
        val pictures = ConversationMediaPictures(files, scope, "web")
        repeat(2) { pictures.load(MediaFile("/p/a.png", 1)) }
        assertEquals(listOf("/p/a.png"), read)
        pictures.load(MediaFile("/p/a.png", 2))
        assertEquals(listOf("/p/a.png", "/p/a.png"), read)
        assertEquals(2, pictures.pictures.value.size)
        scope.cancel()
    }
}
