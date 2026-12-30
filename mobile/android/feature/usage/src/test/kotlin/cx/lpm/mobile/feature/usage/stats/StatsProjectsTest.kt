package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageDailyModel
import cx.lpm.mobile.core.model.UsageSession
import cx.lpm.mobile.core.model.UsageTokens
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The Stats screen's projects, as the desktop's `projectsPanelRows.test.ts` has them. */
class StatsProjectsTest {
    private val copies = mapOf("atlas-fix" to "atlas", "atlas-dark" to "atlas")

    private fun tokens(total: Long) = UsageTokens(total, 0, 0, 0, 0, 0, 0, total)

    private fun used(key: String, total: Long, sessions: Int = 1) =
        UsageBreakdown(key, key, sessions, tokens(total), null, false)

    @Test
    fun `a copy's usage is part of its project`() {
        val rows = usageProjectRows(
            listOf(
                used("river", 50),
                used("atlas", 40, sessions = 2),
                used("atlas-fix", 20),
                used("atlas-dark", 30)
            ),
            copies
        )
        assertEquals(listOf("atlas", "river"), rows.map { it.key })
        assertEquals(90L, rows[0].tokens)
        assertEquals(4, rows[0].sessions)
        assertEquals(listOf("atlas-dark", "atlas-fix"), rows[0].copies.map { it.key })
        assertEquals(emptyList<UsageProjectRow>(), rows[1].copies)
    }

    @Test
    fun `a copy stands under a project that did nothing itself`() {
        val rows = usageProjectRows(listOf(used("atlas", 0), used("atlas-fix", 20)), copies)
        assertEquals(listOf("atlas"), rows.map { it.key })
        assertEquals(1, rows[0].copies.size)
    }

    @Test
    fun `removed projects share the last row`() {
        val rows = usageProjectRows(
            listOf(
                used("Removed projects/old-api", 90),
                used("river", 10),
                used("Removed projects/landing", 5)
            ),
            emptyMap()
        )
        assertEquals(listOf("river", REMOVED_PROJECTS), rows.map { it.key })
        assertEquals(95L, rows[1].tokens)
        assertEquals(listOf("old-api", "landing"), rows[1].copies.map { it.label })
        assertEquals("old-api", removedProjectName("Removed projects/old-api"))
        assertNull(removedProjectName("river"))
    }

    @Test
    fun `a copy is no project of its own but each removed one is`() {
        val projects = listOf("atlas", "atlas-fix", "Removed projects/a", "Removed projects/b")
        assertEquals(3, usageProjectCount(projects.map { used(it, 1) }, copies))
    }

    @Test
    fun `a session is priced by each of its models`() {
        val million = tokens(1_000_000)
        fun session(model: String, vararg models: String) = UsageSession(
            provider = "claude",
            project = "atlas",
            model = model,
            startedAt = 0,
            lastAt = 0,
            tokens = million,
            models = models.map { UsageDailyModel("claude", it, million, false, false) }
        )
        val two = session("Multiple models", "claude-opus-4-8", "claude-haiku-4-5")
        assertEquals(6.0, estimateSessionCost(two) ?: 0.0, 0.001)
        assertEquals(1.0, estimateSessionCost(session("claude-haiku-4-5")) ?: 0.0, 0.001)
        assertNull(estimateSessionCost(session("Multiple models")))
        assertNull(estimateSessionCost(session("glm-4.6", "glm-4.6")))
        assertEquals("<$0.01", formatPrice(0.002))
        assertEquals("$0", formatPrice(0.0))
    }
}
