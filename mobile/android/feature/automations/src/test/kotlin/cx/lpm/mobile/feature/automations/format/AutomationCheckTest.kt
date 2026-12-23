package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.feature.automations.entry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AutomationCheckTest {
    @Test
    fun `a failed check is told to the agent the way the desktop tells it`() {
        val failed = entry(
            1,
            """"verified":false,"verifyCommand":"pnpm test","verifyExitCode":1,"verifyOutput":"FAIL a.test\n""""
        )
        assertEquals("exit 1", automationCheckExit(failed))
        assertEquals(
            """
            The check that runs after you finish failed (exit 1).

            It ran:
            ```
            pnpm test
            ```

            It said:
            ```
            FAIL a.test
            ```

            Fix what it found, then run it again to make sure it passes.
            """.trimIndent(),
            automationCheckPrompt(failed)
        )
    }

    @Test
    fun `an older run names no command and no code`() {
        val old = entry(1, """"verified":false""")
        assertEquals("", automationCheckExit(old))
        assertEquals(
            "The check that runs after you finish failed.\n\nIt printed nothing.\n\n" +
                "Fix what it found, then check your work again.",
            automationCheckPrompt(old)
        )
    }

    @Test
    fun `backticks in the output don't end its fence`() {
        val failed = entry(1, """"verified":false,"verifyOutput":"```js"""")
        assertTrue(automationCheckPrompt(failed).contains("It said:\n````\n```js\n````"))
    }

    @Test
    fun `only a finished run can fail its check`() {
        assertTrue(entry(1, """"verified":false""").checkFailed)
        assertFalse(entry(1, """"verified":true""").checkFailed)
        assertFalse(entry(1, """"result":"error","verified":false""").checkFailed)
        assertFalse(entry(1).checkFailed)
    }
}
