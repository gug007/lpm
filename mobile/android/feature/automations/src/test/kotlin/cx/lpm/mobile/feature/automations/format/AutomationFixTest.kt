package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.feature.automations.entry
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AutomationFixTest {
    private val failed =
        " ✓ a.test\\n ✗ b.test (1 failed)\\n   → expected 1, got 2\\n\\n Tests  1 failed"

    private fun run(at: Long, result: String, output: String) =
        entry(at, """"result":"$result","output":"$output","durationSecs":61""")

    private fun command(kind: String = "cmd") =
        job(""""runKind":"$kind","description":"npm test"""")

    @Test
    fun `a failed run says its first error line`() {
        assertEquals("✗ b.test (1 failed)", automationFailedLine(run(1, "error", failed), "cmd"))
        assertEquals(
            "two",
            automationFailedLine(run(1, "timed-out", "one\\n two \\n\\n"), "cmd")
        )
        assertNull(automationFailedLine(run(1, "completed", failed), "cmd"))
        assertNull(automationFailedLine(run(1, "canceled", failed), "cmd"))
        assertNull(automationFailedLine(run(1, "error", failed), "prompt"))
        assertNull(automationFailedLine(run(1, "error", ""), "cmd"))
    }

    @Test
    fun `only the newest failed command can be fixed`() {
        fun offers(at: Long, vararg runs: AutomationHistoryEntry, kind: String = "cmd"): Boolean {
            val threads = automationThreads(runs.toList())
            return automationOffersFix(command(kind), threads, threads.first { it.root.at == at })
        }
        assertTrue(offers(2, run(1, "completed", "ok"), run(2, "error", failed)))
        assertFalse(offers(1, run(1, "error", failed), run(2, "completed", "ok")))
        assertFalse(offers(1, run(1, "completed", "ok")))
        assertFalse(offers(1, run(1, "canceled", failed)))
        assertFalse(offers(1, run(1, "error", "")))
        assertFalse(offers(1, run(1, "error", failed), kind = "prompt"))
    }

    @Test
    fun `the agent is told the command and what it printed`() {
        assertEquals(
            """
            The “Nightly tests” automation runs `npm test` in this project, and it failed. What it printed:

            ```
            boom
            bang
            ```

            Find the cause and fix it.
            """.trimIndent(),
            automationFixPrompt(command(), run(1, "error", "boom\\nbang"))
        )
        val long = automationFixPrompt(
            command(),
            run(1, "timed-out", (1..150).joinToString("\\n"))
        )
        assertTrue(
            "it was stopped because it ran too long. The last 100 lines it printed:\n\n```\n51\n" in
                long
        )
    }
}
