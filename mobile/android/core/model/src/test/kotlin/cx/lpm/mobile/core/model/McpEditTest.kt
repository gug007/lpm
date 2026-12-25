package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** An MCP server's files, and an edit kept over one that changed (iOS McpWordsTests). */
class McpEditTest {
    private fun obj(text: String) = Json.parseToJsonElement(text).jsonObject

    private fun files(vararg sources: Triple<String, String, String>): List<String> =
        McpServerList.parse(
            obj(
                """{"servers": [{"key": "global:context7", "name": "context7", "sources": [${
                    sources.joinToString(",") { (agent, scope, path) ->
                        val written = path.replace("\\", "\\\\")
                        """{"id": "$agent:$scope:", "agent": "$agent", "scope": "$scope", "path": "$written"}"""
                    }
                }]}]}"""
            )
        ).servers.single().files

    private fun user(vararg paths: String) =
        files(*paths.map { Triple("claude", "user", it) }.toTypedArray())

    @Test
    fun aProjectsFilesAreNamedFromItsFolder() {
        assertEquals(
            listOf(".mcp.json", ".codex/config.toml"),
            files(
                Triple("claude", "project", "/Users/me/dev/app/.mcp.json"),
                Triple("codex", "project", "/Users/me/dev/app/.codex/config.toml")
            )
        )
    }

    @Test
    fun aFileIsNamedOnceFromItsHome() {
        val shared = "/Users/Shared/.claude.json"
        assertEquals(
            listOf("~/.claude.json"),
            user("/home/dev/.claude.json", "/home/dev/.claude.json")
        )
        assertEquals(listOf("~\\.claude.json"), user("C:\\Users\\me\\.claude.json"))
        assertEquals(listOf(shared), user(shared))
        assertEquals(
            listOf("~/.claude.json", "~/work/.claude.json", "~/.codex/config.toml"),
            user("~/.claude.json", "/Users/me/work/.claude.json", "/Users/me/.codex/config.toml")
        )
    }

    private fun form(env: String, base: String) = McpServerForm.parse(
        obj(
            """{"key": "global:context7", "name": "context7", "group": "global", "transport": "stdio",
                "command": "npx", "env": [$env], "agents": ["claude"],
                "base": {"claude:user:default": "$base"}}"""
        )
    )

    @Test
    fun anEditStaysOverTheServerAsItIsNow() {
        val secret = """{"key": "API_KEY", "hidden": true}"""
        val edit = McpDraft.of(form(secret, base = "v1")).copy(command = "bunx")
        val next = edit.rebased(form(secret, base = "v2"))
        assertEquals("bunx", next.command)
        assertEquals(mapOf("claude:user:default" to "v2"), next.input.base)
        assertTrue(next.env[0].hidden)
        assertTrue(next.isDirty)

        val without = edit.rebased(form("", base = "v2"))
        assertFalse(without.env[0].hidden)
        assertEquals(McpIssueText.NoValue("API_KEY"), without.issue(null)?.text)

        val gone = edit.rebased(null)
        assertTrue(gone.isNew)
        assertNull(gone.input.previous)
    }

    private fun list(kind: String) = McpServerList.parse(
        obj(
            """{"servers": [{"key": "global:context7", "name": "context7",
                "problem": {"kind": "$kind", "text": "Why."}}]}"""
        )
    )

    @Test
    fun aServerSomeAccountsMissCanBeSavedAsItIs() {
        val draft = McpDraft.of(form("", base = "v1"))
        assertFalse(draft.isDirty)
        assertTrue(draft.missingAccounts(list("accounts")))
        assertEquals("Why.", draft.problem(list("accounts"))?.text)
        assertFalse(draft.missingAccounts(list("differs")))
        assertFalse(draft.missingAccounts(null))
        assertFalse(draft.copy(agents = listOf(McpAgent.Codex)).missingAccounts(list("accounts")))
    }
}
