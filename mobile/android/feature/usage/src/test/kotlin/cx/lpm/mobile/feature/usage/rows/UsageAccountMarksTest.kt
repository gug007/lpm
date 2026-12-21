package cx.lpm.mobile.feature.usage.rows

import cx.lpm.mobile.core.model.ClaudeAccountInfo
import cx.lpm.mobile.core.model.ClaudeInUse
import cx.lpm.mobile.core.model.CodexAccountInfo
import cx.lpm.mobile.core.model.LimitWindow
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.ProviderLimits
import org.junit.Assert.assertEquals
import org.junit.Test

/** The "in use" and "pool" tags of the usage rows and the Usage widget. */
class UsageAccountMarksTest {
    private val now = 1_792_065_600_000.0

    private fun rows(claude: List<String>, codex: List<String>): List<UsageRow> {
        val readings = claude.map { "claude:$it" to reading("claude", it) } +
            codex.map {
                if (it == "default") {
                    "codex" to reading("codex", null)
                } else {
                    "codex:$it" to reading("codex", it)
                }
            }
        return usageRows(
            LimitsSnapshot(readings.toMap(), true, null),
            null,
            claude.map { ClaudeAccountInfo(it, it, it, true, "", "max", true) },
            now,
            now,
            codex.map { CodexAccountInfo(it, it, true, "") }
        )
    }

    private fun reading(provider: String, account: String?) = ProviderLimits(
        provider,
        account,
        null,
        null,
        LimitWindow(10.0, (now / 1000).toLong() + 86_400),
        now.toLong()
    )

    private fun tags(rows: List<UsageRow>, claude: ClaudeInUse?, codex: String?) =
        UsageAccountMarks(rows, claude, codex).let { marks ->
            rows.mapNotNull { row -> marks.of(row)?.let { row.id to it } }.toMap()
        }

    private val inUse = ClaudeInUse("default", listOf("work"), null, pinned = false)

    @Test
    fun `each tool's accounts are tagged on their own`() = assertEquals(
        mapOf(
            "claude:default" to UsageAccountMark.Current,
            "claude:work" to UsageAccountMark.Standby,
            "codex:team" to UsageAccountMark.Current
        ),
        tags(rows(listOf("default", "work"), listOf("default", "team")), inUse, "team")
    )

    @Test
    fun `a tool's lone account needs no tag`() {
        assertEquals(
            setOf("codex"),
            tags(rows(listOf("default"), listOf("default", "team")), inUse, "default").keys
        )
        assertEquals(
            setOf("claude:default", "claude:work"),
            tags(rows(listOf("default", "work"), listOf("default")), inUse, "default").keys
        )
    }

    @Test
    fun `an SSH project's screen tags nothing`() = assertEquals(
        emptyMap<String, UsageAccountMark>(),
        tags(rows(listOf("default", "work"), listOf("default", "team")), null, null)
    )
}
