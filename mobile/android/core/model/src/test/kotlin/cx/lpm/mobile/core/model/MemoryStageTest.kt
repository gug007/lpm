package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Where a session's work stands, as a list sends it. */
class MemoryStageTest {
    private fun stage(json: String): MemoryStage? =
        MemorySession.parse(Json.parseToJsonElement(json) as JsonObject).stage

    @Test
    fun `a row takes the stage the Mac sends`() {
        assertEquals(
            MemoryStage(next = true, text = "Wire the picker"),
            stage("""{"name":"a","stage":{"next":true,"text":"Wire the picker"}}""")
        )
        assertEquals(
            MemoryStage(next = false, text = "Released."),
            stage("""{"name":"a","stage":{"text":"Released."}}""")
        )
        assertNull(stage("""{"name":"a","stage":null}"""))
        assertNull(stage("""{"name":"a"}"""))
        assertNull(stage("""{"name":"a","stage":{"next":true,"text":""}}"""))
    }
}
