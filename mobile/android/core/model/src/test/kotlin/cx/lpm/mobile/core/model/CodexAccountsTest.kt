package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CodexAccountsTest {
    private fun obj(json: String) = Json.parseToJsonElement(json).jsonObject

    private fun project(json: String) = Project.parse(obj(json))

    private val accounts = CodexAccounts.parse(
        obj(
            """
            {"accounts": [
              {"id": "default", "signedIn": true, "email": "you@example.com", "plan": "Pro"},
              {"id": "team", "label": "Team", "signedIn": true, "email": "you@work.example"},
              {"id": "side", "label": "Side", "signedIn": true, "sameAs": "team"},
              {"id": "old", "label": "Old laptop", "signedIn": false},
              {"id": "bare", "label": ""}]}
            """
        )
    )

    @Test
    fun `every account is named, a removed one too`() {
        assertEquals(
            listOf("Main login", "Team", "Side", "Old laptop", "Removed account"),
            accounts.accounts.map { accounts.label(it.id) }
        )
        assertEquals("Main login", accounts.label(""))
        assertEquals("Removed account", accounts.label("gone"))
        assertNull(accounts.accounts.last().name)
    }

    @Test
    fun `a row says its use, a shared login or that it's signed out`() {
        val (_, team, side, old) = accounts.accounts
        assertEquals("5h 8%", accounts.detail(team, "5h 8%"))
        assertNull(accounts.detail(team, null))
        assertEquals("Same login as Team · 5h 8%", accounts.detail(side, "5h 8%"))
        assertEquals("Not signed in", accounts.detail(old, "5h 8%"))
    }

    @Test
    fun `the menu needs an account beyond the main login`() {
        assertTrue(accounts.hasAdded)
        assertFalse(CodexAccounts(accounts.accounts.take(1)).hasAdded)
        assertFalse(CodexAccounts.parse(obj("{}")).hasAdded)
    }

    @Test
    fun `a project uses its own account, else its parent's, else the main login`() {
        val parent = project("""{"name": "api", "codexAccount": "team"}""")
        assertEquals("team", accounts.inUse(parent, null))
        val copy = project("""{"name": "api-1", "parentName": "api"}""")
        assertEquals("team", accounts.inUse(copy, parent))
        assertEquals("default", accounts.inUse(copy.withCodexAccount(""), parent))
        assertEquals("side", accounts.inUse(copy.withCodexAccount("side"), parent))
        assertEquals("default", accounts.inUse(project("""{"name": "web"}"""), null))
    }

    @Test
    fun `a removed account is the main login, and an SSH project has none here`() {
        val gone = project("""{"name": "web", "codexAccount": "gone"}""")
        assertEquals("default", accounts.inUse(gone, null))
        assertEquals(
            listOf(true, false, false, false),
            listOf("gone", "team", "", null).map(accounts::isRemoved)
        )
        assertNull(accounts.inUse(project("""{"name": "far", "isRemote": true}"""), null))
    }

    @Test
    fun `the main login's reading goes by the tool alone`() {
        assertEquals("codex", limitsKey("codex", "default"))
        assertEquals("codex:team", limitsKey("codex", "team"))
        assertEquals("claude:default", limitsKey("claude", "default"))
    }
}
