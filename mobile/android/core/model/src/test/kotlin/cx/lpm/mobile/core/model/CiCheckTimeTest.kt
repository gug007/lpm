package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CiCheckTimeTest {
    private fun check(state: String, fields: String = ""): CiCheck {
        val text = """{ "name": "test", "workflow": "CI", "state": "$state",
            "url": "https://github.com/o/r/actions/runs/7/job/1"$fields }"""
        return CiCheck.parse(Json.parseToJsonElement(text) as JsonObject)!!
    }

    private val started = """, "startedAt": "2026-12-24T10:00:00Z""""
    private val now = java.time.Instant.parse("2026-12-24T10:01:20Z").toEpochMilli()

    private fun checks(vararg all: CiCheck) =
        GitChecks("main", null, GitChecks.Commit("abc1234def", "", ""), all.toList(), null)

    @Test
    fun `a running check says how long against the usual`() {
        val running = check("pending", """$started, "usualSeconds": 118""")
        assertEquals("1m 20s, usually 2m", running.detail(now))
        assertEquals(80f / 118, running.time.progress(running.state, now)!!, 0.001f)
        assertEquals("1m 20s", check("pending", started).detail(now))
        assertNull(check("pending", started).time.progress(CiCheck.State.PENDING, now))
        assertEquals("Waiting", check("pending").detail(now))
    }

    @Test
    fun `a check past its usual time never looks finished`() {
        val late = check("pending", """$started, "usualSeconds": 20""")
        assertEquals("1m 20s, usually 20s", late.detail(now))
        assertEquals(0.95f, late.time.progress(late.state, now)!!, 0f)
    }

    @Test
    fun `a finished check says how long it took`() {
        // GitLab's times carry fractions and an offset.
        val done = """, "startedAt": "2026-12-24T12:00:00.250+02:00",
            "completedAt": "2026-12-24T10:00:22.900Z""""
        assertEquals("Passed in 22s", check("pass", done).detail(now))
        assertEquals("Failed after 22s", check("fail", done).detail(now))
        assertEquals(
            "Passed in 22s · on fcb454f",
            check("pass", """$done, "commit": "fcb454f"""").detail(now)
        )
        assertEquals("Skipped", check("skipped").detail(now))
        assertEquals("", check("pass").detail(now))
    }

    @Test
    fun `a check run again drops its old times and keeps the usual one`() {
        val failed =
            check("fail", """$started, "completedAt": "2026-12-24T10:00:22Z", "usualSeconds": 30""")
        val again = checks(failed).rerunning(listOf("7")).checks.single()
        assertEquals("Waiting", again.detail(now))
        assertEquals(30, again.time.usual)
    }

    @Test
    fun `the heading counts what passed, and names workflows only when there are several`() {
        val lint = check("pass").copy(name = "lint")
        assertEquals("1 of 2 passed", checks(check("fail"), lint, check("skipped")).passedLabel)
        assertEquals("All passed", checks(lint).passedLabel)
        assertFalse(checks(check("fail"), lint).manyWorkflows)
        assertFalse(checks(lint, lint.copy(name = "Vercel", workflow = "")).manyWorkflows)
        assertTrue(checks(lint, lint.copy(workflow = "Deploy")).manyWorkflows)
    }
}
