package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConversationLimitTest {
    private val now = 1_800_000_000_000.0

    private fun account(id: String, signedIn: Boolean = true) = ClaudeAccountInfo(
        id = id,
        label = id.replaceFirstChar { it.uppercase() },
        name = null,
        signedIn = signedIn,
        email = "",
        plan = "",
        confirmed = false
    )

    private fun accounts(vararg list: ClaudeAccountInfo) = ClaudeAccounts(
        list.toList(),
        ClaudeSwitching(false, false, null, emptyList(), 3, emptyMap(), emptyMap())
    )

    private fun window(used: Double, resetsIn: Long = 3600) =
        LimitWindow(used, (now / 1000).toLong() + resetsIn)

    private fun snapshot(vararg readings: Pair<String, Pair<LimitWindow?, LimitWindow?>>) =
        LimitsSnapshot(
            entries = readings.associate { (id, windows) ->
                "claude:$id" to ProviderLimits("claude", id, null, windows.first, windows.second, 0)
            },
            claudeEnabled = true,
            nowMs = null
        )

    private fun pick(
        list: List<ClaudeAccountInfo>,
        vararg readings: Pair<String, Pair<LimitWindow?, LimitWindow?>>,
        current: String? = "default"
    ): String? = ConversationLimit.pick(list, current, snapshot(*readings), now)?.id

    private fun term(stop: LimitStop? = null, canSwitch: Boolean = true) = TerminalInfo(
        id = "t",
        label = "Claude",
        project = "p",
        cols = 80,
        rows = 24,
        remote = false,
        pinned = false,
        emoji = "",
        cli = "claude",
        canSwitchAccount = canSwitch,
        claudeAccount = "default",
        limitStop = stop
    )

    @Test
    fun `an error reads as a usage limit by its words`() {
        assertTrue(
            ConversationLimit.reads("You've hit your weekly limit · resets 5am (Asia/Yerevan)")
        )
        assertTrue(ConversationLimit.reads("Claude AI usage limit reached|1760000000"))
        assertTrue(ConversationLimit.reads("5-hour limit reached ∙ resets 3pm"))
        assertTrue(ConversationLimit.reads("Opus Limit Reached"))
        assertFalse(ConversationLimit.reads("API Error: 529 Overloaded"))
        assertFalse(ConversationLimit.reads("You hit your\nrate limit"))
        assertFalse(ConversationLimit.reads("Rate limit exceeded, retry later"))
    }

    @Test
    fun `the account with the most room is offered and ones without readings follow`() {
        val list = listOf(account("default"), account("work"), account("spare"), account("team"))
        assertEquals(
            "spare",
            pick(list, "work" to (window(30.0) to window(80.0)), "spare" to (window(60.0) to null))
        )
        assertEquals(
            "team",
            pick(list, "work" to (null to window(100.0)), "spare" to (null to window(100.0)))
        )
        assertEquals(
            "work",
            pick(list, "work" to (null to window(40.0)), "spare" to (null to window(40.0)))
        )
    }

    @Test
    fun `the tab's own account and ones signed out are skipped`() {
        val list = listOf(account("default"), account("work", signedIn = false), account("spare"))
        assertEquals("default", pick(list, current = "spare"))
        assertNull(pick(listOf(account("default"), account("work", signedIn = false))))
    }

    @Test
    fun `a window past its reset no longer counts`() {
        val list = listOf(account("default"), account("work"), account("spare"))
        assertEquals(
            "spare",
            pick(
                list,
                "work" to (null to window(100.0, resetsIn = -60)),
                "spare" to (null to window(10.0))
            )
        )
        assertEquals(
            "work",
            pick(
                list,
                "work" to (window(5.0) to window(100.0, resetsIn = -60)),
                "spare" to (null to window(10.0))
            )
        )
    }

    @Test
    fun `the Mac's offer comes first and a tab that can't move offers nothing`() {
        val list = accounts(account("default"), account("work"), account("spare"))
        val stop = LimitStop(
            kind = "limit",
            account = "default",
            accountLabel = "Main login",
            window = "weekly",
            model = null,
            resetsAt = 0,
            offer = LimitStop.Offer("work", "Work", null, null, near = false),
            firstFree = null
        )
        val reading = snapshot("work" to (null to window(90.0)), "spare" to (null to window(10.0)))
        assertEquals(
            ConversationLimitMove.Offer("work", "Work"),
            ConversationLimit.move(term(stop), true, list, reading, now)?.offer
        )
        assertEquals(
            ConversationLimitMove.Offer("spare", "Spare"),
            ConversationLimit.move(term(), true, list, reading, now)?.offer
        )
        assertNull(ConversationLimit.move(term(stop), false, list, reading, now))
        assertNull(
            ConversationLimit.move(term(stop), true, accounts(account("default")), reading, now)
        )
        assertNull(ConversationLimit.move(term(stop, canSwitch = false), true, list, reading, now))
    }

    @Test
    fun `only a conversation ending on a limit error counts`() {
        val limit = ConversationItem(
            "e",
            ConversationItem.Kind.Notice(
                "You've hit your weekly limit · resets 5am",
                ConversationNoticeKind.Error
            )
        )
        val other = ConversationItem(
            "o",
            ConversationItem.Kind.Notice("API Error: 500", ConversationNoticeKind.Error)
        )
        val reply = ConversationItem("r", ConversationItem.Kind.Text("Done."))
        assertTrue(ConversationLimit.endsOnLimit(listOf(reply, limit)))
        assertFalse(ConversationLimit.endsOnLimit(listOf(limit, reply)))
        assertFalse(ConversationLimit.endsOnLimit(listOf(other)))
    }
}
