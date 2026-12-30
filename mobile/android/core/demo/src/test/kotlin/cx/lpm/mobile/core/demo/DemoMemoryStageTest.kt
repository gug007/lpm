package cx.lpm.mobile.core.demo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The demo reads where a session stands as the Mac's `remote_memory/stage.rs` does. */
class DemoMemoryStageTest {
    private val entries = "## Timeline\n\n### 2026-12-25 — codex\n- Next: upgrades\n\n" +
        "### 2026-12-26 — claude\n"

    @Test
    fun `the newest entry's next step comes first`() {
        assertEquals(
            mapOf("next" to true, "text" to "set mode, then test"),
            demoMemoryStage(
                "# A\n\n## Current state\nWorks.\n\n$entries- **Next:** set `mode`, then test"
            )
        )
        assertEquals(
            mapOf("next" to true, "text" to "ship it"),
            demoMemoryStage("$entries- Next:\n  - ship it")
        )
    }

    @Test
    fun `without one it is how things are`() {
        assertEquals(
            mapOf("next" to false, "text" to "Released in 2.3.0."),
            demoMemoryStage(
                "# A\n\n## Current state\nReleased in 2.3.0. Nothing is left.\n\n$entries- Done: all"
            )
        )
        assertEquals(
            mapOf("next" to false, "text" to "One"),
            demoMemoryStage("## Current state\n- One\n- Two")
        )
        assertNull(demoMemoryStage("# Only a title"))
    }
}
