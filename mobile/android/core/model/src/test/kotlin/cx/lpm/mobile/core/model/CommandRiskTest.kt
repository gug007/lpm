package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CommandRiskTest {
    private fun said(command: String) =
        CommandRisk.of(command)?.let { it.reason to command.substring(it.range) }

    @Test
    fun namesWhatCantBeUndoneAndThePartThatDoesIt() {
        assertEquals(
            "Rewrites history on the remote" to "git push --force",
            said("npm run build\ngit push --force origin main")
        )
        assertEquals("Deletes files" to "rm", said("cd web && rm -rf dist"))
        assertEquals("Deletes data" to "DROP TABLE", said("psql -c 'DROP TABLE users'"))
        assertEquals("Discards changes" to "git restore .", said("git restore ."))
    }

    @Test
    fun letsEverydayCommandsThrough() {
        assertNull(said("npm test"))
        assertNull(said("git push origin main"))
    }
}
