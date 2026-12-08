package cx.lpm.mobile.feature.usage.rows

import cx.lpm.mobile.core.model.ClaudeAccountInfo
import cx.lpm.mobile.core.model.LimitWindow
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.ProviderLimits
import org.junit.Assert.assertEquals
import org.junit.Test

/** Which usage rows show and which fold into "4 more accounts". */
class UsageRowFoldTest {
    private val now = 1_792_065_600_000.0
    private val accounts = listOf("default", "work", "personal", "client", "laptop")

    private fun reading(provider: String, account: String?, used: Double) = ProviderLimits(
        provider,
        account,
        null,
        null,
        LimitWindow(used, (now / 1000).toLong() + 86_400),
        now.toLong()
    )

    private fun rows(
        used: Map<String, Double>,
        codex: Double? = null,
        ids: List<String> = accounts
    ): List<UsageRow> {
        val entries = buildMap {
            used.forEach { (id, percent) -> put("claude:$id", reading("claude", id, percent)) }
            if (codex != null) put("codex", reading("codex", null, codex))
        }
        val infos = ids.map { ClaudeAccountInfo(it, it, it, true, "", "max", true) }
        return usageRows(LimitsSnapshot(entries, true, null), null, infos, now, now)
    }

    private fun check(
        rows: List<UsageRow>,
        shown: List<String>,
        folded: List<String>,
        current: String = "default"
    ) {
        val fold = foldUsageRows(rows, current)
        assertEquals(shown, fold.shown.map { it.id })
        assertEquals(folded, fold.folded.map { it.id })
    }

    @Test
    fun `near its limit comes first, then the account in use`() = check(
        rows(mapOf("default" to 27.0, "work" to 11.0), codex = 96.0),
        shown = listOf("codex", "claude:default"),
        folded = listOf("claude:work", "claude:personal", "claude:client", "claude:laptop")
    )

    @Test
    fun `a tool's only account is in use`() = check(
        rows(mapOf("default" to 27.0, "work" to 11.0), codex = 12.0),
        shown = listOf("claude:default", "codex"),
        folded = listOf("claude:work", "claude:personal", "claude:client", "claude:laptop")
    )

    @Test
    fun `an account near its limit shows without being in use`() = check(
        rows(mapOf("default" to 27.0, "client" to 90.0), codex = 12.0),
        shown = listOf("claude:client", "claude:default", "codex"),
        folded = listOf("claude:work", "claude:personal", "claude:laptop")
    )

    @Test
    fun `another account in use takes the place`() = check(
        rows(mapOf("default" to 27.0, "work" to 11.0), codex = 96.0),
        shown = listOf("codex", "claude:work"),
        folded = listOf("claude:personal", "claude:client", "claude:laptop", "claude:default"),
        current = "work"
    )

    @Test
    fun `one more account shows in place of the line`() = check(
        rows(
            mapOf("default" to 27.0, "work" to 11.0),
            codex = 12.0,
            ids = listOf("default", "work")
        ),
        shown = listOf("claude:default", "codex", "claude:work"),
        folded = emptyList()
    )

    @Test
    fun `nothing folds with no row to show`() = check(
        rows(mapOf("work" to 11.0)),
        shown = listOf("claude:work", "claude:personal", "claude:client", "claude:laptop"),
        folded = emptyList()
    )
}
