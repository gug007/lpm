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
                "weekly": {"usedPercent": 60}}}}
            """
        ).jsonObject
    )

    private fun week(account: String?): Double? =
        ConversationMeter(ConversationUsage(1, 2, 50), "codex", account).weeklyUsed(snapshot)

    @Test
    fun `a Codex tab shows its own account's week`() {
        assertEquals(60.0, week("team"))
        assertEquals(10.0, week("default"))
    }

    @Test
    fun `an account with no reading shows no other's`() {
        assertNull(week("side"))
    }

    @Test
    fun `an older Mac's tab takes the freshest reading`() {
        assertEquals(10.0, week(null))
    }
}
