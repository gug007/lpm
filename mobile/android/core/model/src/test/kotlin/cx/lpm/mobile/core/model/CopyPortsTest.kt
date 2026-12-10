package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CopyPortsTest {
    private fun obj(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private val original = Project.parse(
        obj(
            """
            {"name": "web", "label": "Web", "copyPorts": 100,
             "allServices": [
               {"name": "next", "cmd": "next dev -p 3000", "port": 3000},
               {"name": "api", "cmd": "node api.js --port=${'$'}PORT", "port": 3001},
               {"name": "worker", "cmd": "node worker.js", "port": 0}
             ]}
            """
        )
    )

    private fun copy(name: String, offset: Int?) = Project.parse(
        obj(
            """{"name": "$name", "parentName": "web", "copyPorts": 100""" +
                (offset?.let { """, "portOffset": $it""" } ?: "") + "}"
        )
    )

    @Test
    fun `a copy reads its step and how far its ports moved`() {
        val copy = Project.parse(
            obj(
                """
                {"name": "web-2", "parentName": "web", "copyPorts": 100, "portOffset": 200,
                 "allServices": [{"name": "next", "cmd": "next dev", "port": 3200, "configPort": 3000,
                                  "configCmd": "next dev -p ${'$'}PORT"}]}
                """
            )
        )
        assertEquals(100, copy.copyPorts)
        assertEquals(200, copy.portOffset)
        val next = copy.allServices.single()
        assertEquals(3200, next.port)
        assertEquals(3000, next.configPort)
        assertEquals("next dev -p \$PORT", next.configCmd)
    }

    @Test
    fun `an older Mac leaves every copy on the original's ports`() {
        val p = Project.parse(
            obj(
                """{"name": "web", "allServices": [{"name": "next", "cmd": "next dev", "port": 3000}]}"""
            )
        )
        assertNull(p.copyPorts)
        assertNull(p.portOffset)
        assertNull(p.allServices.single().configPort)
        assertEquals("next dev", p.allServices.single().configCmd)
    }

    @Test
    fun `the original's services on a port, flagging one whose command names it`() {
        assertEquals(
            listOf(
                PortedService("next", 3000, fixed = true),
                PortedService("api", 3001, fixed = false)
            ),
            original.portedServices()
        )
    }

    @Test
    fun `a port only counts as named on its own`() {
        assertTrue(namesPort("next dev -p 3000", 3000))
        assertTrue(namesPort("3000", 3000))
        assertTrue(namesPort("--port=3000 --host", 3000))
        assertFalse(namesPort("next dev -p 30001", 3000))
        assertFalse(namesPort("serve 13000", 3000))
        assertFalse(namesPort("echo $3000", 3000))
    }

    @Test
    fun `a default on a port lpm sets doesn't count`() {
        assertFalse(namesPort("python3 -m http.server \${PORT:-3000}", 3000))
        assertFalse(namesPort("serve --port \${LPM_PORT_WEB-3000}", 3000))
        assertTrue(namesPort("serve --port \${DEV_PORT:-3000}", 3000))
    }

    @Test
    fun `new copies take the lowest slots no copy holds`() {
        val copies = listOf(copy("web-2", 100), copy("web-3", 300), copy("web-4", null))
        assertEquals(listOf(2), nextCopySlots(copies, 100, 1))
        assertEquals(listOf(2, 4, 5), nextCopySlots(copies, 100, 3))
        assertEquals(listOf(1), nextCopySlots(emptyList(), 100, 1))
    }

    @Test
    fun `the plan shows three ports and trails off after`() {
        assertEquals("3100", copyPortPlan(3000, listOf(1), 100))
        assertEquals("3100 · 3200 · 3300", copyPortPlan(3000, listOf(1, 2, 3), 100))
        assertEquals("3100 · 3300 · 3400…", copyPortPlan(3000, listOf(1, 3, 4, 5), 100))
    }

    @Test
    fun `each line pads the names so the ports line up`() {
        assertEquals(
            listOf("next  3000 → 3200 · 3400", "api   3001 → 3201 · 3401"),
            copyPortLines(original.portedServices(), listOf(2, 4), 100)
        )
    }

    @Test
    fun `a copy finds its original, an original itself`() {
        val all = listOf(original, copy("web-2", 100))
        assertEquals("web", all[1].originalIn(all).name)
        assertEquals("web", original.originalIn(all).name)
    }

    @Test
    fun `turning it off clears how far a copy moved`() {
        val copy = copy("web-2", 100)
        assertEquals(
            Pair(null, null),
            copy.withCopyPorts(null).let {
                it.copyPorts to it.portOffset
            }
        )
        assertEquals(Pair(100, 100), copy.withCopyPorts(100).let { it.copyPorts to it.portOffset })
    }
}
