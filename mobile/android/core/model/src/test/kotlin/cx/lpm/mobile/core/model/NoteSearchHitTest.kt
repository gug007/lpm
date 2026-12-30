package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class NoteSearchHitTest {
    private fun hit(json: String) = NoteSearchHit.parse(Json.parseToJsonElement(json) as JsonObject)

    @Test
    fun `a hit names the files it found and the project it's in`() {
        val found = hit(
            """{"id":"m","chatId":"c","chatTitle":"General","ts":5,"snippet":"",""" +
                """"files":[{"name":"invoice.pdf","size":2048}],"project":"api"}"""
        )
        assertEquals(listOf(NoteFile("invoice.pdf", 2048)), found.files)
        assertEquals("api", found.project)
    }

    @Test
    fun `an older Mac's has neither`() {
        val older = hit("""{"id":"m","chatId":"c","snippet":"hello"}""")
        assertEquals(emptyList<NoteFile>(), older.files)
        assertEquals("", older.project)
    }
}
