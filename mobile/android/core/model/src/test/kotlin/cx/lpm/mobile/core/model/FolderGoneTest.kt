package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FolderGoneTest {
    private fun read(fields: String) =
        Project.parse(Json.parseToJsonElement("""{"name":"auth"$fields}""").jsonObject)

    @Test
    fun `nothing starts while the folder is gone`() {
        val gone = read(""","folderGone":"~/Projects/auth-service"""")
        assertEquals("~/Projects/auth-service", gone.folderGone)
        assertTrue(gone.startWaits)
    }

    @Test
    fun `what it already runs can be stopped`() {
        assertFalse(read(""","running":true,"folderGone":"~/auth"""").startWaits)
    }

    @Test
    fun `a folder in place and an older Mac say nothing`() {
        assertNull(read("").folderGone)
        assertFalse(read(""","folderGone":""""").startWaits)
    }
}
