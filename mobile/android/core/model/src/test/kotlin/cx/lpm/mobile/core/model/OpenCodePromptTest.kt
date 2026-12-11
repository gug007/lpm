package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class OpenCodePromptTest {
    @Test
    fun `a file named last gets a space after it`() {
        assertEquals("Fix @src/a.ts ", shutFileList("Fix @src/a.ts"))
        assertEquals("@a ", shutFileList("@a"))
        for (same in listOf("Fix @src/a.ts now", "Mail a@b.co", "/tmp/a@2x.png", "")) {
            assertEquals(same, shutFileList(same))
        }
    }
}
