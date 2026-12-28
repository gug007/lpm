package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Which account's week a conversation's context card shows. */
class ConversationMeterTest {
    private val snapshot = LimitsSnapshot.parse(
        Json.parseToJsonElement(
            """
            {"claudeEnabled": true, "limits": {
              "codex": {"provider": "codex", "updatedAt": 200, "weekly": {"usedPercent": 10}},
              "codex:team": {"provider": "codex", "accountId": "team", "updatedAt": 100,
                "weekly": {"usedPercent": 60}},
              "claude:default": {"provider": "claude", "updatedAt": 100,
                "weekly": {"usedPercent": 25}},
              "claude:work": {"provider": "claude", "accountId": "work", "updatedAt": 200,
                "weekly": {"usedPercent": 90}}}}
            """
        ).jsonObject
    )

    private fun week(account: String?, provider: String = "codex"): Double? =
        ConversationMeter(ConversationUsage(1, 2, 50), provider, account).weeklyUsed(snapshot)

    @Test
    fun `a Codex tab shows its own account's week`() {
        assertEquals(60.0, week("team"))
        assertEquals(10.0, week("default"))
    }

    @Test
    fun `a Claude tab shows its own account's week`() {
        assertEquals(25.0, week("default", "claude"))
        assertEquals(90.0, week("work", "claude"))
    }

    @Test
    fun `an account with no reading shows no other's`() {
        assertNull(week("side"))
        assertNull(week("side", "claude"))
    }

    @Test
    fun `an older Mac's tab takes the freshest reading`() {
        assertEquals(10.0, week(null))
        assertEquals(90.0, week(null, "claude"))
    }
}
