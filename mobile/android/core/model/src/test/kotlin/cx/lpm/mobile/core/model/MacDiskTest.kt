package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MacDiskTest {
    private fun disk(more: String = "") = MacDisk.parse(
        Json.parseToJsonElement("""{"low":true,"free":14200000000,"total":494000000000$more}""")
            as JsonObject
    )

    private val found = ""","comesBack":{"bytes":37200000000,""" +
        """"groups":[{"name":"Build files","bytes":24000000000}]}"""

    @Test
    fun `it says what is free and what makes room`() {
        val state = disk(found)
        assertEquals("Your Mac is low on disk space", MacDisk.lowTitle("your Mac"))
        assertEquals(
            "14.2 GB is free. What comes back by itself makes room for 37.2 GB more.",
            state.line("Mac")
        )
        assertEquals("Free 37.2 GB…", state.button)
        assertEquals(
            listOf(MacDisk.Group("Build files", 24_000_000_000)),
            state.comesBack?.groups
        )
    }

    @Test
    fun `there is no button until it is added up or with nothing to free`() {
        assertNull(disk().button)
        assertEquals(
            "14.2 GB is free. Adding up what comes back by itself…",
            disk().line("Mac")
        )
        val none = disk(""","comesBack":{"bytes":0,"groups":[]}""")
        assertNull(none.button)
        assertEquals(
            "14.2 GB is free. Open Disk space on the PC to choose what else can go.",
            none.line("PC")
        )
    }

    @Test
    fun `how far it is`() {
        val state = disk(
            ""","cleaning":{"freed":9300000000,"of":37200000000,"name":"web · target"}"""
        )
        assertEquals(0.25f, state.cleaning!!.fraction, 0.001f)
        assertEquals("14.2 GB is free. Freed 9.3 GB of 37.2 GB so far.", state.line("Mac"))
        assertEquals("Show Progress…", state.button)
    }

    @Test
    fun `sizes read as on the Mac`() {
        assertEquals("2 GB", MacDisk.size(2_000_000_000))
        assertEquals("250 MB", MacDisk.size(250_000_000))
        assertEquals("494 GB", MacDisk.size(494_000_000_000))
    }
}
