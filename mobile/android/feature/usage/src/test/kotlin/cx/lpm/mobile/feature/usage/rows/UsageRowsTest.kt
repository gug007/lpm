package cx.lpm.mobile.feature.usage.rows

import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.ClaudeAccountInfo
import cx.lpm.mobile.core.model.LimitWindow
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.ProviderLimits
import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageTokens
import cx.lpm.mobile.feature.usage.usage.UsageReading
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UsageRowsTest {
    private val now = 1_792_065_600_000.0
    private val hour = 3_600_000.0

    private fun window(used: Double, resetsIn: Double) =
        LimitWindow(used, ((now + resetsIn) / 1000).toLong())

    private fun claude(
        account: String,
        weekly: LimitWindow?,
        fiveHour: LimitWindow?,
        age: Double = 0.0
    ) = ProviderLimits("claude", account, null, fiveHour, weekly, (now - age).toLong())

    private fun account(id: String, name: String?, email: String = "") =
        ClaudeAccountInfo(id, name ?: id, name, true, email, "max", true)

    /** The demo Mac: two accounts that reported, three that haven't yet, and Codex. */
    private val demo = LimitsSnapshot(
        entries = mapOf(
            "claude:default" to claude("default", window(27.0, 96 * hour), window(62.0, 3 * hour)),
            "claude:work" to
                claude("work", window(11.0, 106 * hour), window(34.0, 2 * hour + 600_000)),
            "codex" to ProviderLimits(
                "codex",
                null,
                "pro",
                window(19.0, 4 * hour),
                window(96.0, 58 * hour),
                now.toLong()
            )
        ),
        claudeEnabled = true,
        nowMs = now
    )
    private val accounts = listOf(
        account("default", null, "you@example.com"),
        account("work", "Work", "you@work.example"),
        account("personal", "Personal"),
        account("client", "Client"),
        account("laptop", "Old laptop")
    )

    private fun spend(provider: String, tokens: Long, sessions: Int) = AgentStats(
        generatedAt = 0,
        days = 1,
        sessions = sessions,
        totals = UsageTokens(0, 0, 0, 0, 0, 0, 0, tokens),
        providers = listOf(
            UsageBreakdown(
                provider,
                provider,
                sessions,
                UsageTokens(0, 0, 0, 0, 0, 0, 0, tokens),
                null,
                false
            )
        ),
        projects = emptyList(),
        models = emptyList(),
        daily = emptyList(),
        recentSessions = emptyList(),
        sources = emptyList()
    )

    @Test
    fun `one row per account, the added ones first, then the main login and Codex`() {
        val rows = usageRows(demo, null, accounts, now, now)
        assertEquals(
            listOf("Work", "Personal", "Client", "Old laptop", "Main login", "Codex"),
            rows.map { it.label }
        )
        assertEquals("claude:work", rows[0].id)
        assertEquals("work", rows[0].account)
        assertNull(rows[5].account)
        assertEquals("you@work.example", rows[0].subtitle)
    }

    @Test
    fun `an account row shows its weekly window over the 5-hour lane`() {
        val work = usageRows(demo, null, accounts, now, now).first()
        assertTrue(work.windowed)
        assertEquals("4d 10h", work.detail)
        assertEquals("11%", work.percentText)
        assertEquals("weekly", work.windowLabel)
        assertEquals("", work.windowShort)
        assertEquals(0.11, work.fraction, 1e-9)
        assertEquals(0.34, work.lane!!.fraction, 1e-9)
        assertEquals(62.0 / 168, work.pace!!, 1e-9)
        assertEquals("5-hour 34% used", work.laneText)
    }

    @Test
    fun `an account that hasn't run yet keeps its row, empty`() {
        val personal = usageRows(demo, null, accounts, now, now)[1]
        assertFalse(personal.windowed)
        assertEquals("—", personal.detail)
        assertEquals("", personal.percentText)
        assertEquals(UsageLane.Empty, personal.lane)
        assertNull(personal.pace)
        assertNull(personal.data)
    }

    @Test
    fun `a window past its reset gives way to the 5-hour one`() {
        val snapshot = LimitsSnapshot(
            mapOf("claude:default" to claude("default", window(90.0, -hour), window(40.0, hour))),
            claudeEnabled = true,
            nowMs = null
        )
        val row = usageRows(snapshot, null, emptyList(), now, now).single()
        assertEquals("Claude", row.label)
        assertEquals("claude:default", row.id)
        assertEquals("5h", row.windowShort)
        assertEquals("5-hour", row.windowLabel)
        assertEquals("1h", row.detail)
        assertEquals(UsageLane.Empty, row.lane)
    }

    private fun mainRow(data: ProviderLimits) = usageRows(
        LimitsSnapshot(mapOf("claude:default" to data), claudeEnabled = true, nowMs = null),
        null,
        emptyList(),
        now,
        now
    ).single()

    @Test
    fun `a 5-hour limit that is used up takes the row until it resets`() {
        val row = mainRow(claude("default", window(30.0, 10 * hour), window(100.0, 1.2 * hour)))
        assertEquals(
            listOf("5h", "1h 12m", "100%"),
            listOf(row.windowShort, row.detail, row.percentText)
        )
        assertTrue(row.reached)
        assertTrue(row.nearLimit)
        assertEquals("weekly 30% used", row.laneText)

        val after = mainRow(claude("default", window(30.0, 10 * hour), window(100.0, 0.0)))
        assertEquals(
            listOf("", "10h", "30%"),
            listOf(after.windowShort, after.detail, after.percentText)
        )
        assertFalse(after.reached)
    }

    @Test
    fun `with both used up the row waits for the later reset`() {
        fun leads(weekly: LimitWindow, fiveHour: LimitWindow) =
            mainRow(claude("default", weekly, fiveHour)).windowLabel
        assertEquals("weekly", leads(window(100.0, 50 * hour), window(100.0, hour)))
        assertEquals("5-hour", leads(window(100.0, hour / 2), window(100.0, hour)))
        assertEquals("weekly", leads(window(100.0, hour), window(100.0, hour)))
        assertEquals("5-hour", leads(window(100.0, hour), LimitWindow(100.0, 0)))
    }

    @Test
    fun `a 5-hour limit that lasts until its reset leaves the weekly row`() {
        val row = mainRow(claude("default", window(30.0, 10 * hour), window(95.0, hour / 12)))
        assertEquals("weekly", row.windowLabel)
        assertFalse(row.reached)
    }

    @Test
    fun `a limit that is used up never reads as old`() {
        val old = { used: Double ->
            mainRow(claude("default", window(30.0, 10 * hour), window(used, hour), age = hour))
        }
        assertFalse(old(100.0).stale)
        assertTrue(old(99.0).stale)
    }

    @Test
    fun `a plan without a 5-hour window draws its weekly one alone`() {
        val weeklyOnly = claude("default", window(60.0, 64 * hour), null).copy(noFiveHour = true)
        val snapshot = LimitsSnapshot(
            mapOf("claude:default" to weeklyOnly),
            claudeEnabled = true,
            nowMs = null
        )
        val row = usageRows(snapshot, null, emptyList(), now, now).single()
        assertEquals("weekly", row.windowLabel)
        assertEquals("60%", row.percentText)
        assertNull(row.lane)
        assertEquals("", row.laneText)
        assertTrue(row.pace != null)
    }

    @Test
    fun `a lone tool with no window shows today's spend instead`() {
        val rows = usageRows(null, spend("codex", 1_234_000, 3), emptyList(), now, now)
        val codex = rows.single()
        assertEquals("codex", codex.id)
        assertEquals("1.2M today", codex.detail)
        assertNull(codex.lane)
        assertEquals(1.0, codex.fraction, 0.0)
        assertEquals("1.2M spent today · 3 sessions", codex.spentLine)
    }

    @Test
    fun `a tool with nothing at all has no row, a removed account is dropped`() {
        assertEquals(emptyList<UsageRow>(), usageRows(null, null, emptyList(), now, now))
        val stray = LimitsSnapshot(
            mapOf("claude:gone" to claude("gone", window(5.0, hour), null)),
            claudeEnabled = true,
            nowMs = null
        )
        assertEquals(emptyList<UsageRow>(), usageRows(stray, null, emptyList(), now, now))
    }

    @Test
    fun `a reading the Mac stamped over 15 minutes ago is stale`() {
        val old = LimitsSnapshot(
            mapOf(
                "claude:default" to
                    claude("default", window(5.0, 96 * hour), null, age = 16 * 60_000.0)
            ),
            claudeEnabled = true,
            nowMs = null
        )
        assertTrue(usageRows(old, null, emptyList(), now, now).single().stale)
        assertFalse(usageRows(old, null, emptyList(), now, now - 2 * 60_000).single().stale)
    }

    @Test
    fun `a window about to run out takes the row and says when`() {
        val row = mainRow(claude("default", window(30.0, 80 * hour), window(80.0, 2.5 * hour)))
        assertTrue(row.runsOut)
        assertEquals(
            listOf("5h", "~38m", "80%"),
            listOf(row.windowShort, row.detail, row.percentText)
        )
        // A fast start is no warning yet, and a limit that is used up comes before one.
        val early = mainRow(claude("default", window(30.0, 80 * hour), window(60.0, 4 * hour)))
        assertFalse(early.runsOut)
        assertEquals("weekly", early.windowLabel)
        val spent = mainRow(claude("default", window(100.0, 80 * hour), window(80.0, 2.5 * hour)))
        assertFalse(spent.runsOut)
        assertEquals("weekly", spent.windowLabel)
    }

    @Test
    fun `the widget keeps to the weekly window`() {
        val weekly = window(30.0, 80 * hour)
        val fiveHour = window(80.0, 2.5 * hour)
        assertEquals("weekly", UsageReading(weekly, fiveHour, now).main.label)
        assertEquals("5-hour", UsageReading(weekly, fiveHour, now, warns = true).main.label)
    }

    @Test
    fun `a signed-out account isn't near its limit, and a row has its account's plan`() {
        val out = LimitsSnapshot(
            mapOf("claude:work" to claude("work", window(97.0, 80 * hour), null)),
            claudeEnabled = true,
            nowMs = null
        )
        val work = account("work", "Work").copy(signedIn = false, planLabel = "Max 20x")
        val row = usageRows(out, null, listOf(work), now, now).single()
        assertTrue(row.signedOut)
        assertFalse(row.nearLimit)
        assertEquals("Max 20x", row.plan)
    }
}
