package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What removing a copy would stop, as iOS's `CopyRemovalTests` has it. */
class CopyActivityTest {
    private fun activity(vararg entries: String, services: String = ""): CopyActivity? {
        val copy = """{"name":"a","running":${services.isNotEmpty()},"services":[$services],
            "statusEntries":[${entries.joinToString()}]}"""
        return CopyActivity.of(Project.parse(Json.parseToJsonElement(copy).jsonObject), NOW)
    }

    private fun entry(value: String, ago: Int, key: String = "claude_code_a") =
        """{"key":"$key","value":"$value","timestamp":${NOW - ago * 60_000L}}"""

    @Test
    fun `an agent at work is named with how long`() {
        assertEquals(
            "Claude Code has worked here for 3 min. Removing stops it.",
            activity(entry("Running", ago = 3))?.text
        )
        assertEquals("agent working", activity(entry("Running", ago = 3))?.label)
        assertEquals("agent needs you", activity(entry("Waiting", ago = 0))?.label)
    }

    @Test
    fun `services count too, and nothing going on says nothing`() {
        val web = activity(entry("Done", ago = 1), services = """{"name":"web"}""")
        assertEquals("Its service web is running. Removing stops it.", web?.text)
        assertNull(web?.label)
        assertEquals(
            "Claude Code is working here. Its services web and api are running too. " +
                "Removing stops them.",
            activity(
                entry("Running", ago = 0),
                services = """{"name":"web"},{"name":"api"}"""
            )?.text
        )
        assertNull(activity(entry("Done", ago = 1)))
    }
}

private const val NOW = 1_000_000_000L
