package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The demo Mac keeps MCP servers as the desktop demo does (iOS McpServersTests). */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoMcpServersTest {
    private fun DemoHarness.servers(t: String, vararg fields: Pair<String, Any?>): Dict =
        exchange(0.3, t, "project" to "storefront", *fields).single(t)

    private fun Dict.keys(): List<String?> = sub("servers").dictList("servers").map {
        it.string("key")
    }

    @Test
    fun theDemoMacKeepsServersAsTheDesktopDemoDoes() = runTest {
        val demo = DemoHarness(this)
        val first = demo.servers("mcpServers", "reqId" to "1")
        assertEquals(true, first.sub("servers").bool("hasProject"))
        assertEquals(
            listOf("project:postgres", "global:context7", "global:figma", "global:playwright"),
            first.keys()
        )
        val rows = first.sub("servers").dictList("servers")
        assertEquals(
            mapOf("kind" to "secret", "text" to "PGPASSWORD is written in the file as plain text."),
            rows[0].sub("problem")
        )
        assertEquals(
            mapOf(
                "kind" to "accounts",
                "text" to "Only in some of your Claude Code accounts. " +
                    "Save it to add it to all of them."
            ),
            rows[2].sub("problem")
        )
        assertEquals(true, rows[3].bool("everywhere"))
        assertEquals(listOf(false, true), rows[1].dictList("agents").map { it.bool("everywhere") })

        val pg = demo.servers("mcpServer", "key" to "project:postgres", "reqId" to "2").sub("form")
        assertEquals(listOf(true, true), pg.dictList("env").map { it.bool("hidden") })
        assertFalse("demo-password-not-real" in pg.string("json").orEmpty())
        assertTrue("\"PGPASSWORD\": \"\${PGPASSWORD}\"" in pg.string("json").orEmpty())

        val figma = demo.servers("mcpServer", "key" to "global:figma", "reqId" to "3").sub("form")
        assertEquals(
            """
            {
              "mcpServers": {
                "figma": {
                  "type": "http",
                  "url": "https://mcp.figma.com/mcp",
                  "headers": {
                    "Authorization": "Bearer ${'$'}{FIGMA_TOKEN}"
                  }
                }
              }
            }
            """.trimIndent(),
            figma.string("json")
        )

        val frames = demo.exchange(
            0.3,
            "mcpServerEnabled",
            "project" to "storefront",
            "key" to "global:context7",
            "on" to false,
            "reqId" to "4"
        )
        val off = frames.single("mcpServerEnabled").sub("servers").dictList("servers")[1]
        assertEquals(false, off.bool("on"))
        assertEquals(listOf(false, true), off.dictList("agents").map { it.bool("on") })
        assertEquals("storefront", frames.single("mcpServersChanged").string("project"))

        val kept = mapOf(
            "name" to "postgres",
            "previous" to "project:postgres",
            "group" to "project",
            "private" to false,
            "transport" to "stdio",
            "command" to "npx",
            "args" to listOf("-y"),
            "url" to "",
            "env" to listOf(
                mapOf("key" to "PGUSER", "value" to null, "fromShell" to null, "was" to "PGUSER"),
                mapOf(
                    "key" to "PGPASSWORD",
                    "value" to "rotated",
                    "fromShell" to null,
                    "was" to null
                )
            ),
            "headers" to emptyList<Dict>(),
            "agents" to listOf("claude"),
            "base" to pg.sub("base")
        )
        assertEquals(
            true,
            demo.servers("mcpServerSave", "server" to kept, "reqId" to "5").bool("ok")
        )
        assertEquals(
            "modified",
            demo.servers("mcpServerSave", "server" to kept, "reqId" to "6").string("error")
        )

        val fresh = mapOf(
            "name" to "github",
            "previous" to null,
            "group" to "project",
            "private" to false,
            "transport" to "stdio",
            "command" to "npx",
            "args" to listOf("-y", "@modelcontextprotocol/server-github"),
            "url" to "",
            "env" to
                listOf(
                    mapOf(
                        "key" to "GITHUB_TOKEN",
                        "value" to null,
                        "fromShell" to "GITHUB_TOKEN",
                        "was" to null
                    )
                ),
            "headers" to emptyList<Dict>(),
            "agents" to listOf("claude", "codex"),
            "base" to emptyMap<String, String>()
        )
        val saved = demo.servers("mcpServerSave", "server" to fresh, "reqId" to "7")
        assertEquals(listOf("project:github", "project:postgres"), saved.keys().take(2))
        val github = saved.sub("servers").dictList("servers")[0]
        assertEquals(null, github["problem"].asDict())

        val base = github.dictList("sources").associate {
            it.string("id") to
                it.string("fingerprint")
        }
        val removed = demo.servers(
            "mcpServerRemove",
            "key" to "project:github",
            "base" to base,
            "reqId" to "8"
        )
        assertFalse("project:github" in removed.keys())

        val global = demo.exchange(
            0.3,
            "mcpServers",
            "project" to "",
            "reqId" to "9"
        ).single("mcpServers")
        assertEquals(false, global.sub("servers").bool("hasProject"))
        assertEquals(listOf("global:context7", "global:figma", "global:playwright"), global.keys())
        assertEquals(true, global.sub("servers").dictList("servers")[0].bool("everywhere"))
    }
}
