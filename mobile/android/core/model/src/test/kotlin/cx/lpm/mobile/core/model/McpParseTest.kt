package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Reading pasted servers: the desktop's mcpParse.test.ts (iOS McpServersTests). */
class McpParseTest {
    @Test
    fun aCommandLineSplitsAsAShellWould() {
        assertEquals(
            listOf("npx", "-y", "@scope/pkg", "--root", "my dir", "a b"),
            McpParse.splitCommandLine("""npx -y "@scope/pkg" --root 'my dir' a\ b""")
        )
        assertEquals(listOf("run", "", "x", "y"), McpParse.splitCommandLine("run \"\" x \\\n y"))
        val line = McpParse.fromCommandLine("API_KEY=abc DEBUG= node server.js --port 3")
        assertEquals("node", line?.command)
        assertEquals(listOf("server.js", "--port", "3"), line?.args)
        assertEquals(
            listOf(McpPastedEntry("API_KEY", "abc"), McpPastedEntry("DEBUG", "")),
            line?.env
        )
        assertEquals("A=b", McpParse.fromCommandLine("A=b")?.command)
    }

    @Test
    fun serverJsonFromAnyAgentsDocs() {
        val s = McpParse.parseServerJson(
            """{"mcpServers":{"postgres":{"command":"npx","args":["-y","pg"],""" +
                """"env":{"DATABASE_URL":"${'$'}{DATABASE_URL}"}},"other":{"url":"https://x.dev/mcp"}}}"""
        )
        assertEquals(
            McpPastedServer(
                "postgres",
                McpTransport.Stdio,
                "npx",
                listOf("-y", "pg"),
                "",
                listOf(McpPastedEntry("DATABASE_URL", "\${DATABASE_URL}")),
                emptyList(),
                1
            ),
            s
        )
        val figma = McpParse.parseServerJson(
            """{"figma": {"type": "http", "url": "https://mcp.figma.com/mcp", "headers": {"X": "1"}}}"""
        )
        assertEquals("figma", figma?.name)
        assertEquals(McpTransport.Http, figma?.transport)
        assertEquals(listOf(McpPastedEntry("X", "1")), figma?.headers)
        val sse = McpParse.parseServerJson("""{"type": "sse", "url": "https://a.dev/sse"}""")
        assertNull(sse?.name)
        assertEquals(McpTransport.Sse, sse?.transport)
        assertEquals(
            "https://g.dev/mcp",
            McpParse.parseServerJson(
                """{"mcpServers": {"g": {"httpUrl": "https://g.dev/mcp"}}}"""
            )?.url
        )
        assertEquals(
            "gh-mcp",
            McpParse.parseServerJson(
                """{"servers": {"gh": {"type": "stdio", "command": "gh-mcp"}}}"""
            )?.command
        )
        val local = McpParse.parseServerJson(
            """{"mcp": {"local": {"type": "local", "command": ["bun", "x", "srv"], "environment": {"A": "1"}}}}"""
        )
        assertEquals("bun", local?.command)
        assertEquals(listOf("x", "srv"), local?.args)
        assertEquals(listOf(McpPastedEntry("A", "1")), local?.env)
        val fragment = McpParse.parseServerJson(
            """"context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"], },"""
        )
        assertEquals("context7", fragment?.name)
        assertEquals(listOf("-y", "@upstash/context7-mcp"), fragment?.args)
        assertNull(McpParse.parseServerJson("not json"))
        assertNull(McpParse.parseServerJson("""{"theme": "dark"}"""))
    }

    @Test
    fun anMcpAddLineFromAReadme() {
        assertEquals(
            McpPastedServer(
                "context7",
                McpTransport.Stdio,
                "npx",
                listOf("-y", "@upstash/context7-mcp"),
                "",
                listOf(McpPastedEntry("API_KEY", "abc")),
                emptyList(),
                0
            ),
            McpParse.fromAddCommand(
                "claude mcp add -s user -e API_KEY=abc context7 -- npx -y @upstash/context7-mcp"
            )
        )
        val pw = McpParse.fromAddCommand(
            "claude mcp add pw npx @playwright/mcp@latest --headless -e X"
        )
        assertEquals("npx", pw?.command)
        assertEquals(listOf("@playwright/mcp@latest", "--headless", "-e", "X"), pw?.args)
        val figma = McpParse.fromAddCommand(
            """claude mcp add --transport http figma https://mcp.figma.com/mcp -H "X-Team: 1""""
        )
        assertEquals("figma", figma?.name)
        assertEquals(McpTransport.Http, figma?.transport)
        assertEquals("https://mcp.figma.com/mcp", figma?.url)
        assertEquals(listOf(McpPastedEntry("X-Team", "1")), figma?.headers)
        val gh = McpParse.fromAddCommand(
            "codex mcp add gh --url https://gh.dev/mcp --bearer-token-env-var GH_TOKEN"
        )
        assertEquals("gh", gh?.name)
        assertEquals(McpTransport.Http, gh?.transport)
        assertEquals(listOf(McpPastedEntry("Authorization", "Bearer \${GH_TOKEN}")), gh?.headers)
        assertNull(McpParse.fromAddCommand("npx -y thing"))
        assertNull(McpParse.fromAddCommand("claude mcp list"))
        assertEquals("x", McpParse.parsePasted("""  {"command": "x"}""")?.command)
        assertEquals("a", McpParse.parsePasted("claude mcp add a -- b")?.name)
        assertEquals("b", McpParse.parsePasted("claude mcp add a -- b")?.command)
    }

    @Test
    fun whatWasInsertedIntoAField() {
        assertEquals("XY", McpParse.inserted("ab", "aXYb"))
        assertEquals("abc", McpParse.inserted("", "abc"))
        assertEquals("", McpParse.inserted("abc", "ab"))
        assertEquals("c", McpParse.inserted("ab", "abc"))
    }
}
