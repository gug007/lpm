package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ClaudeOrgAccountTest {
    private fun project(json: String) = Project.parse(Json.parseToJsonElement(json).jsonObject)

    private fun accounts(extra: String = "", allowed: String = "") = ClaudeAccounts.parse(
        Json.parseToJsonElement(
            """
            {"accounts": [{"id": "default", "signedIn": true, "plan": "max"},
                          {"id": "side", "label": "Side", "signedIn": true, "plan": "pro", "sameAs": "default"},
                          {"id": "work", "label": "Work", "signedIn": true, "plan": "team"},
                          {"id": "out", "label": "Old", "signedIn": false}],
             "switching": {"allowed": [$allowed]}$extra}
            """
        ).jsonObject
    )

    private val web = project("""{"name": "web"}""")

    @Test
    fun `only an organization's account is asked about`() {
        assertTrue(accounts().asksFirst("work", web, null))
        assertFalse(accounts().asksFirst("side", web, null))
        assertFalse(accounts().asksFirst("default", web, null))
        assertFalse(accounts().asksFirst("out", web, null))
        assertFalse(accounts().asksFirst("gone", web, null))
    }

    @Test
    fun `one in use, allowed, or with the setting off isn't asked about`() {
        val pinned = project("""{"name": "web", "claudeAccount": "work"}""")
        assertFalse(accounts().asksFirst("work", pinned, null))
        val copy = project("""{"name": "web-1", "parentName": "web"}""")
        assertFalse(accounts().asksFirst("work", copy, pinned))
        assertFalse(accounts(allowed = "\"work\"").asksFirst("work", web, null))
        assertFalse(accounts(extra = ""","askOrgAccount": false""").asksFirst("work", web, null))
    }

    @Test
    fun `a row names the login it shares before its usage`() {
        val a = accounts()
        val side = a.account("side")!!
        assertEquals("Same login as Main login", a.detail(side, null))
        assertEquals("Same login as Main login · 7d 41%", a.detail(side, "7d 41%"))
        assertEquals("7d 41%", a.detail(a.account("work")!!, "7d 41%"))
        assertNull(a.detail(a.account("work")!!, null))
        assertEquals("Not signed in", a.detail(a.account("out")!!, "7d 41%"))
    }
}
