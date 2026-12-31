package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class CrashStartTest {
    @Test
    fun `a crash is read from its last error`() {
        val log = "ready\nError: first\n    at a.ts:1\nback up\n\n" +
            "TypeError: second\n    at b.ts:2\n\nNode.js v22\n"
        assertEquals(5, CrashStart.line(log))
        assertEquals("TypeError: second", log.substring(CrashStart.offset(log)).lines().first())
    }

    @Test
    fun `one that printed no error is read from its last lines`() {
        val log = (1..20).joinToString("\n") { "line $it" } + "\n\n"
        assertEquals(14, CrashStart.line(log))
        assertEquals("line 15", log.substring(CrashStart.offset(log)).lines().first())
    }

    @Test
    fun `a short log is read from its start`() {
        assertEquals(0, CrashStart.offset("bye\n"))
        assertEquals(0, CrashStart.offset(""))
    }
}
