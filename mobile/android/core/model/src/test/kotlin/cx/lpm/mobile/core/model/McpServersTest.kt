package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MCP servers: what the phone reads, what a save sends, and what the form says is wrong.
 * The draft cases are the desktop's mcpDraft.test.ts (iOS McpServersTests).
 */
class McpServersTest {
    private fun obj(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private val form = McpServerForm.parse(
        obj(
            """
            {"key": "project:postgres", "name": "postgres", "group": "project", "private": false,
             "transport": "stdio", "command": "npx", "args": ["-y", "pg"], "url": "",
             "env": [
               {"key": "PGPASSWORD", "value": null, "fromShell": null, "hidden": true},
               {"key": "DATABASE_URL", "value": null, "fromShell": "DATABASE_URL", "hidden": false},
               {"key": "MODE", "value": "dev ${'$'}{X}", "fromShell": null, "hidden": false}
             ],
             "headers": [], "agents": ["claude", "codex"],
             "base": {"claude:project:": "f1", "codex:project:": "f2"}, "json": "{}"}
            """
        )
    )

    private val list = McpServerList.parse(
        obj("""{"hasProject": true, "servers": [{"key": "global:context7"}]}""")
    )

    private fun stdio(change: McpDraft.() -> McpDraft = { this }): McpDraft =
        McpDraft.new(hasProject = true).copy(name = "srv", command = "node").change()

    private fun shell(key: String, value: String) =
        McpEntryDraft(key = key, fromShell = true, value = value)

    // Decoding

    @Test
    fun theListReadsAsTheMacSendsIt() {
        val servers = McpServerList.parse(
            obj(
                """
                {"hasProject": true, "unsupported": null, "errors": ["~/.codex/config.toml can't be read."],
                 "claudeTrusted": true, "codexTrusted": false,
                 "servers": [{
                   "key": "global:figma", "name": "figma", "group": "global", "transport": "http",
                   "detail": "https://mcp.figma.com/mcp", "envKeys": [], "headerKeys": ["Authorization"],
                   "on": true, "switchable": true, "everywhere": false,
                   "agents": [{"agent": "claude", "on": true, "everywhere": false, "scope": "user"},
                              {"agent": "codex", "on": false, "everywhere": true, "scope": "user"},
                              {"agent": "gemini", "on": true, "everywhere": true, "scope": "user"}],
                   "sources": [{"id": "claude:user:default", "agent": "claude", "scope": "user",
                                "account": "default", "path": "~/.claude.json", "on": true, "fingerprint": "v1"}],
                   "problem": {"kind": "approval", "text": "Refused.", "turnedDown": true, "program": "uvx"}, "editable": true
                 }]}
                """
            )
        )
        assertEquals(listOf("~/.codex/config.toml can't be read."), servers.errors)
        assertNull(servers.unsupported)
        assertFalse(servers.codexTrusted)
        val row = servers.servers[0]
        assertEquals(McpTransport.Http, row.transport)
        assertEquals(listOf(McpAgent.Claude, McpAgent.Codex), row.agents.map { it.agent })
        assertEquals(listOf(McpAgent.Codex), row.everywhereAgents.map { it.agent })
        assertEquals(
            McpProblem("approval", "Refused.", turnedDown = true, program = "uvx"),
            row.problem
        )
        assertEquals(mapOf("claude:user:default" to "v1"), row.base)
        assertEquals(McpSwitch.OnHere, row.switch(hasProject = true))
        assertTrue(row.matches("AUTHOR"))
        assertFalse(row.matches("postgres"))
        assertEquals(McpSwitch.Fixed, row.copy(switchable = false).switch(hasProject = true))
        assertEquals(McpSwitch.NoProject, row.copy(switchable = false).switch(hasProject = false))
        assertEquals(
            McpSwitch.OffEverywhere,
            row.copy(on = false, everywhere = true).switch(hasProject = true)
        )
    }

    @Test
    fun aSaveSendsNullForAValueKeptInTheFile() {
        val wire = McpDraft.of(form).input.wire
        assertEquals("project:postgres", wire["previous"].asString())
        assertEquals(false, wire["private"].asBool())
        val env = wire.objects("env")!!
        assertEquals(JsonNull, env[0]["value"])
        assertEquals("PGPASSWORD", env[0]["was"].asString())
        assertEquals("DATABASE_URL", env[1]["fromShell"].asString())
        assertEquals(
            mapOf("claude:project:" to "f1", "codex:project:" to "f2"),
            wire.stringMap("base")
        )
        val fresh = McpDraft.new(hasProject = true).copy(name = "x", command = "y").input.wire
        assertEquals(JsonNull, fresh["previous"])
    }

    // The save input (mcpDraft.test.ts)

    @Test
    fun aHiddenValueGoesBackAsNullNamingWhereItWas() {
        val d = McpDraft.of(form).let {
            it.copy(
                env = it.env.mapIndexed { i, e ->
                    if (i ==
                        0
                    ) {
                        e.copy(key = "PG_PASSWORD")
                    } else {
                        e
                    }
                }
            )
        }
        val input = d.input
        assertEquals("project:postgres", input.previous)
        assertEquals(form.base, input.base)
        assertEquals(
            listOf(
                McpEntryInput("PG_PASSWORD", null, null, "PGPASSWORD"),
                McpEntryInput("DATABASE_URL", null, "DATABASE_URL", null),
                McpEntryInput("MODE", "dev \${X}", null, null)
            ),
            input.env
        )
        val typed = McpDraft.of(form).let {
            it.copy(
                env = it.env.mapIndexed { i, e ->
                    if (i ==
                        0
                    ) {
                        e.copy(value = "new")
                    } else {
                        e
                    }
                }
            )
        }
        assertEquals(McpEntryInput("PGPASSWORD", "new", null, null), typed.input.env[0])
    }

    @Test
    fun aSaveSendsOnlyWhatTheTransportUses() {
        val d =
            stdio {
                copy(
                    args = " -y \n\n pkg ",
                    url = "https://x",
                    headers = listOf(McpEntryDraft.blank("A", "1"))
                )
            }
        assertEquals(listOf("-y", "pkg"), d.input.args)
        assertEquals("", d.input.url)
        assertEquals(emptyList<McpEntryInput>(), d.input.headers)
        val h =
            stdio {
                copy(
                    transport = McpTransport.Http,
                    url = " https://x.dev/mcp ",
                    env = listOf(McpEntryDraft.blank("A", "1"))
                )
            }
        assertEquals("", h.input.command)
        assertEquals(emptyList<String>(), h.input.args)
        assertEquals("https://x.dev/mcp", h.input.url)
        assertEquals(emptyList<McpEntryInput>(), h.input.env)
        assertFalse(stdio { copy(group = McpGroup.Global, private = true) }.input.private)
    }

    @Test
    fun aFormIsDirtyOnceChanged() {
        val d = McpDraft.of(form)
        assertFalse(d.isDirty)
        assertTrue(d.copy(agents = listOf(McpAgent.Claude)).isDirty)
        assertFalse(McpDraft.new(hasProject = true).isDirty)
        assertTrue(McpDraft.new(hasProject = true).copy(name = "x").isDirty)
    }

    // Validation

    @Test
    fun theFormNamesWhatsMissingOrWrong() {
        assertEquals(McpField.Name, stdio { copy(name = "") }.issue(list)?.field)
        assertEquals(McpIssueText.NameChars, stdio { copy(name = "a b") }.issue(list)?.text)
        assertEquals(
            McpIssueText.NameTaken("context7", McpGroup.Global),
            stdio { copy(name = "context7", group = McpGroup.Global) }.issue(list)?.text
        )
        assertNull(stdio { copy(name = "context7") }.issue(list))
        assertEquals(McpField.Command, stdio { copy(command = " ") }.issue(list)?.field)
        assertEquals(
            McpField.Url,
            stdio {
                copy(transport = McpTransport.Http, url = "mcp.dev")
            }.issue(list)?.field
        )
        assertEquals(McpField.Agents, stdio { copy(agents = emptyList()) }.issue(list)?.field)
    }

    @Test
    fun theFormChecksVariablesAndHeaders() {
        assertEquals(
            McpIssueText.BadKey("1A", header = false),
            stdio { copy(env = listOf(McpEntryDraft.blank("1A", "x"))) }.issue(list)?.text
        )
        assertEquals(
            McpIssueText.Twice("a"),
            stdio {
                copy(env = listOf(McpEntryDraft.blank("A", "x"), McpEntryDraft.blank("a", "y")))
            }.issue(list)?.text
        )
        assertEquals(
            McpIssueText.NoValue("A"),
            stdio {
                copy(env = listOf(McpEntryDraft.blank("A", "")))
            }.issue(list)?.text
        )
        val empty = McpServerList.parse(obj("""{"hasProject": true}"""))
        assertEquals(
            McpField.Env,
            stdio {
                copy(env = listOf(shell("A", "1x")))
            }.issue(empty)?.field
        )
        assertNull(stdio { copy(env = listOf(McpEntryDraft.blank("", ""))) }.issue(list))
        val h = stdio {
            copy(
                transport = McpTransport.Http,
                url = "https://x.dev",
                headers = listOf(McpEntryDraft.blank("Bad Header", "1"))
            )
        }
        assertEquals(McpField.Headers, h.issue(list)?.field)
        assertNull(McpDraft.of(form).issue(list))
    }

    @Test
    fun codexIsBlockedFromWhatItCantRun() {
        assertNull(stdio { copy(transport = McpTransport.Sse) }.agentBlock(McpAgent.Claude))
        assertEquals(
            McpBlock.Sse,
            stdio {
                copy(transport = McpTransport.Sse)
            }.agentBlock(McpAgent.Codex)
        )
        assertEquals(McpBlock.JustForMe, stdio { copy(private = true) }.agentBlock(McpAgent.Codex))
        assertNull(
            stdio {
                copy(group = McpGroup.Global, private = true)
            }.agentBlock(McpAgent.Codex)
        )
        assertEquals(
            McpBlock.Renamed("API_KEY"),
            stdio { copy(env = listOf(shell("API_KEY", "MY_KEY"))) }.agentBlock(McpAgent.Codex)
        )
        assertNull(
            stdio {
                copy(env = listOf(shell("API_KEY", "API_KEY")))
            }.agentBlock(McpAgent.Codex)
        )
        assertEquals(
            McpField.Agents,
            stdio {
                copy(transport = McpTransport.Sse, url = "https://x.dev/sse")
            }.issue(list)?.field
        )
    }

    @Test
    fun secretLookingValuesInAProjectsFilesAreAskedAbout() {
        val d = stdio {
            copy(
                env = listOf(
                    McpEntryDraft.blank("API_KEY", "abc"),
                    McpEntryDraft.blank("MODE", "dev"),
                    McpEntryDraft.blank("BLOB", "x".repeat(24)),
                    shell("TOKEN", "TOKEN"),
                    McpEntryDraft.blank("AUTH", "\${AUTH}")
                )
            )
        }
        assertEquals(listOf("API_KEY", "BLOB"), d.committedSecrets)
        assertEquals(emptyList<String>(), d.copy(private = true).committedSecrets)
        assertEquals(emptyList<String>(), d.copy(group = McpGroup.Global).committedSecrets)
        assertEquals(emptyList<String>(), McpDraft.of(form).committedSecrets)
        assertTrue(McpEntryDraft.blank("API_KEY", "x").looksSecret)
        assertFalse(McpEntryDraft.blank("API_KEY", "\${X}").looksSecret)
    }

    @Test
    fun aKeyKeptAsTextIsNamedWithItsFiles() {
        val secret = { key: String, value: String -> McpEntryDraft.blank(key, value).isSecretText }
        assertTrue(secret("API_KEY", "abc"))
        assertTrue(secret("BLOB", "x".repeat(24)))
        assertFalse(secret("API_KEY", ""))
        assertFalse(secret("API_KEY", "\${API_KEY}"))
        assertFalse(secret("MODE", "dev"))
        assertFalse(shell("API_KEY", "API_KEY").isSecretText)
        assertTrue("a value the Mac kept in the file", McpDraft.of(form).env[0].isSecretText)

        assertEquals(listOf(".mcp.json", ".codex/config.toml"), stdio().savedFiles)
        assertTrue(stdio().inProjectFiles)
        val private = stdio { copy(private = true, agents = listOf(McpAgent.Claude)) }
        assertEquals(listOf("~/.claude.json"), private.savedFiles)
        assertFalse(private.inProjectFiles)
        assertFalse(stdio { copy(group = McpGroup.Global) }.inProjectFiles)
        assertEquals(emptyList<String>(), stdio { copy(agents = emptyList()) }.savedFiles)
    }

    @Test
    fun readingFromTheShellNamesAVariableItTakes() {
        val key = McpEntryDraft.blank("API_KEY", "abc").readFromShell()
        assertTrue(key.fromShell)
        assertEquals("API_KEY", key.value)
        assertEquals("X_API_KEY", McpEntryDraft.blank("X-Api-Key").shellName)
        assertEquals("_1PASSWORD", McpEntryDraft.blank("1Password").shellName)
        assertEquals("", McpEntryDraft.blank().shellName)
    }

    @Test
    fun aSwitchReachesTheAgentsItCovers() {
        val row = { everywhere: Boolean ->
            McpServerList.parse(
                obj(
                    """{"servers": [{"key": "global:context7", "everywhere": $everywhere, "agents": [
                         {"agent": "claude", "on": true, "everywhere": false},
                         {"agent": "codex", "on": true, "everywhere": true}]}]}"""
                )
            ).servers.single()
        }
        val both = listOf(McpAgent.Claude, McpAgent.Codex)
        assertEquals(McpReach(listOf(McpAgent.Claude), false), row(false).switchReaches(null))
        assertEquals(McpReach(both, true), row(true).switchReaches(null))
        assertEquals(
            McpReach(listOf(McpAgent.Codex), true),
            row(false).switchReaches(McpAgent.Codex)
        )
    }

    @Test
    fun aPastedServerFillsTheForm() {
        val d = McpDraft.new(hasProject = true).withPasted(
            McpPastedServer(
                "my.server",
                McpTransport.Sse,
                "",
                emptyList(),
                "https://a.dev/sse",
                emptyList(),
                listOf(McpPastedEntry("Authorization", "\${TOKEN}")),
                0
            )
        )
        assertEquals("my-server", d.name)
        assertEquals(McpTransport.Sse, d.transport)
        assertEquals(listOf(McpAgent.Claude), d.agents)
        assertTrue(d.headers[0].fromShell)
        assertEquals("TOKEN", d.headers[0].value)
        val kept = stdio { copy(name = "mine") }.withPasted(
            McpPastedServer(
                "theirs",
                McpTransport.Stdio,
                "x",
                listOf("y"),
                "",
                emptyList(),
                emptyList(),
                0
            )
        )
        assertEquals("mine", kept.name)
        assertEquals("y", kept.args)
    }

    @Test
    fun aCommandPastedIntoTheFieldSplitsOrFillsTheForm() {
        val base = McpDraft.new(
            hasProject = true
        ).copy(env = listOf(McpEntryDraft.blank("KEEP", "1")))
        val line = base.withCommand("API_KEY=abc node server.js --port 3")
        assertEquals("node", line.command)
        assertEquals("server.js\n--port\n3", line.args)
        assertEquals(listOf("KEEP", "API_KEY"), line.env.map { it.key })
        val add = base.withCommand("claude mcp add gh -- npx -y gh-mcp")
        assertEquals("gh", add.name)
        assertEquals("npx", add.command)
        assertEquals("n", base.withCommand("n").command)
        assertEquals("np", base.copy(command = "n").withCommand("np").command)
    }

    @Test
    fun theFooterNamesTheFilesASaveWrites() {
        assertEquals(listOf(".mcp.json", ".codex/config.toml"), stdio().savedIn)
        assertEquals(
            listOf("~/.codex/config.toml"),
            stdio { copy(group = McpGroup.Global, agents = listOf(McpAgent.Codex)) }.savedIn
        )
        assertEquals(
            listOf("~/.claude.json (this folder)"),
            stdio { copy(private = true, agents = listOf(McpAgent.Claude)) }.savedIn
        )
    }
}
