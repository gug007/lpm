package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentTabFactsTest {
    private fun json(text: String) = Json.parseToJsonElement(text).jsonObject

    private fun project(entries: String, scheduled: String = "") = Project.parse(
        json("""{"name":"api","statusEntries":[$entries],"scheduledPanes":[$scheduled]}""")
    )

    private fun rows(entries: String, now: Long = 1_000_000) =
        projectAgentRows(project(entries), now, emptyMap())

    @Test
    fun `a fork reads its number in front of its name alone`() {
        assertEquals("Fix login", withoutForkSuffix("Fix login · fork"))
        assertEquals("Fix login", withoutForkSuffix("Fix login · fork 12"))
        assertEquals("Fix login · forks", withoutForkSuffix("Fix login · forks"))
        assertEquals("Fix login", withoutForkSuffix("Fix login"))
        val term = TerminalInfo.parse(json("""{"id":"t1","label":"Fix login · fork 2","fork":2}"""))
        assertEquals("Fix login", term.name)
        assertEquals(
            "My · fork",
            TerminalInfo.parse(json("""{"id":"t2","label":"My · fork"}""")).name
        )
        val row = rows(
            """{"key":"claude_code_a","value":"Running","timestamp":2,"paneID":"t1",""" +
                """"tab":"Fix login · fork 2"}"""
        ).withTabFacts(emptyList(), AgentTabFacts(forks = mapOf("t1" to 2))).single()
        assertEquals(2, row.fork)
        assertEquals("Fix login", row.name)
        assertEquals("Fix login · fork 2", row.title)
    }

    @Test
    fun `only a finished agent reads as scheduled`() {
        val marked = rows(
            """{"key":"claude_code_a","value":"Done","timestamp":5000,"turnStart":1000,""" +
                """"endedAt":5000,"paneID":"t1"},""" +
                """{"key":"claude_code_b","value":"Running","timestamp":5000,"paneID":"t2"}"""
        ).withTabFacts(listOf("t1", "t2")).associateBy { it.terminalId }
        assertTrue(marked.getValue("t1").scheduled)
        assertFalse(marked.getValue("t2").scheduled)
        assertEquals("Scheduled, 4s", marked.getValue("t1").reading(9_000))
    }

    @Test
    fun `a status reply keeps the scheduled tabs an older Mac leaves out`() {
        val listed = project("", scheduled = "\"t1\"")
        assertEquals(listOf("t1"), listed.withStatus(emptyList(), emptyList()).scheduledPanes)
        val emptied = listed.withStatus(emptyList(), emptyList(), scheduled = emptyList())
        assertEquals(emptyList<String>(), emptied.scheduledPanes)
    }

    @Test
    fun `a plan's limit counts down, then says the agent can go on`() {
        val stop = LimitStop.parse(
            json(
                """{"kind":"limit","accountLabel":"Work","window":"fiveHour","resetsAt":7200}"""
            )
        )
        val limit = AgentLimit.of(stop)!!
        assertEquals("Work hit its 5-hour limit", limit.headline)
        assertEquals("Limit · 1h", limit.words(HOUR.toDouble()))
        assertEquals("Can go on", limit.words(2.0 * HOUR))
        assertEquals("Limit", AgentLimit("", 0).words(0.0))
        assertNull(AgentLimit.of(LimitStop.parse(json("""{"kind":"hold"}"""))))

        val facts = AgentTabFacts(limits = mapOf("t1" to limit))
        val stopped = rows(
            """{"key":"claude_code_a","value":"Error","timestamp":5000,"paneID":"t1"}"""
        ).withTabFacts(emptyList(), facts).single()
        assertEquals("Limit", stopped.stateLabel)
        assertEquals("Limit · 1h", stopped.reading(HOUR))
        val working = rows(
            """{"key":"claude_code_a","value":"Running","timestamp":5000,"paneID":"t1"}"""
        ).withTabFacts(emptyList(), facts).single()
        assertNull(working.limit)
    }

    @Test
    fun `a paused agent counts from when it stopped`() {
        val row = rows(
            """{"key":"claude_code_a","value":"Running","timestamp":1000,"turnStart":1000,""" +
                """"pausedAt":60000,"shells":["npm test"],"paneID":"t1"}"""
        ).single()
        assertEquals("5m", row.elapsed(360_000))
        assertEquals("1 shell, 5m", row.reading(360_000))
    }

    @Test
    fun `the title's menu says what a paused agent waits on and when a limit resets`() {
        fun detail(row: ProjectAgentRow) = SwitchableAgent("api", "API", "t1", row).detail(360_000)
        val row = rows(
            """{"key":"claude_code_a","value":"Running","timestamp":1000,"paneID":"t1"}"""
        ).single()
        assertEquals("API · 5m", detail(row))
        assertEquals(
            "API · Paused · 1 shell",
            detail(row.copy(pause = AgentPause(2_000, listOf("npm test"))))
        )
        assertEquals("API · Limit · 1h", detail(row.copy(limit = AgentLimit("", 3_960))))
        assertEquals("API", detail(row.copy(since = null)))
    }

    @Test
    fun `a form says which of its questions is on screen`() {
        fun dialog(current: Int) = AgentDialog(
            id = "d",
            question = "Which?",
            details = emptyList(),
            options = emptyList(),
            tabs = listOf("Color", "Size", "Submit").mapIndexed { index, label ->
                AgentDialogTab(label, done = index == 2, current = index == current)
            }
        )
        assertEquals(AgentDialogStep(2, 2, "Size"), dialog(1).step)
        assertNull(dialog(2).step)
        assertNull(dialog(-1).step)
    }

    private companion object {
        const val HOUR = 3_600_000L
    }
}
