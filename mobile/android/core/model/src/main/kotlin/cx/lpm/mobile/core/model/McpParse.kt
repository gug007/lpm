package cx.lpm.mobile.core.model

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// Reading what people paste into the MCP server form: a whole command line, as a README
// shows it, and a server's JSON from any agent's docs. The desktop's mcpParse.ts, iOS
// McpParse.swift.

data class McpPastedEntry(val key: String, val value: String)

data class McpPastedServer(
    val name: String?,
    val transport: McpTransport,
    val command: String,
    val args: List<String>,
    val url: String,
    val env: List<McpPastedEntry>,
    val headers: List<McpPastedEntry>,
    /** How many more servers the snippet held, which the form leaves out. */
    val others: Int
)

/** A pasted command line as the form's fields. */
data class McpCommandLine(
    val command: String,
    val args: List<String>,
    val env: List<McpPastedEntry>
)

object McpParse {
    private val ASSIGNMENT = Regex("^([A-Za-z_][A-Za-z0-9_]*)=(.*)$", RegexOption.DOT_MATCHES_ALL)
    private val URL_START = Regex("^https?://")
    private val TRAILING_COMMA = Regex(",(\\s*[}\\]])")
    private val END_COMMA = Regex(",\\s*$")

    /**
     * A command line split the way a POSIX shell splits it: quotes group, a backslash
     * escapes, and quotes themselves go.
     */
    fun splitCommandLine(line: String): List<String> {
        val out = mutableListOf<String>()
        val cur = StringBuilder()
        var has = false
        var quote: Char? = null
        var i = 0
        while (i < line.length) {
            val c = line[i]
            if (quote != null) {
                when {
                    c == quote -> quote = null
                    c == '\\' && quote == '"' && i + 1 < line.length -> cur.append(line[++i])
                    else -> cur.append(c)
                }
            } else if (c == '"' || c == '\'') {
                quote = c
                has = true
            } else if (c == '\\' && i + 1 < line.length) {
                val next = line[++i]
                if (next != '\n') {
                    cur.append(next)
                    has = true
                }
            } else if (c.isWhitespace()) {
                if (has) out.add(cur.toString())
                cur.clear()
                has = false
            } else {
                cur.append(c)
                has = true
            }
            i++
        }
        if (has) out.add(cur.toString())
        return out
    }

    /** `KEY=value` words before the command become environment variables. */
    fun fromCommandLine(line: String): McpCommandLine? {
        val words = splitCommandLine(line.trimmingWhitespace()).toMutableList()
        val env = mutableListOf<McpPastedEntry>()
        while (words.size > 1) {
            val m = ASSIGNMENT.find(words[0]) ?: break
            words.removeAt(0)
            env.add(McpPastedEntry(m.groupValues[1], m.groupValues[2]))
        }
        if (words.isEmpty()) return null
        return McpCommandLine(words[0], words.drop(1), env)
    }

    private fun entries(v: JsonElement?): List<McpPastedEntry> =
        (v as? JsonObject)?.map { (key, value) ->
            McpPastedEntry(key, value.asString() ?: value.toString())
        }.orEmpty()

    private fun isServer(v: JsonElement?): Boolean {
        val o = v as? JsonObject ?: return false
        return listOf("command", "url", "httpUrl", "serverUrl").any { o[it].asString() != null } ||
            o["command"] is JsonArray
    }

    private fun serverOf(def: JsonObject, name: String?, others: Int): McpPastedServer {
        val url = listOf("url", "httpUrl", "serverUrl")
            .firstNotNullOfOrNull { def[it].asString() }
            .orEmpty()
        val kind = def["type"].asString()?.lowercase().orEmpty()
        // OpenCode writes the command and its arguments as one list.
        val commandList = (def["command"] as? JsonArray)?.mapNotNull { it.asString() }
        if (url.isNotEmpty() && commandList == null && def["command"].asString() == null) {
            return McpPastedServer(
                name = name,
                transport = if (kind == "sse") McpTransport.Sse else McpTransport.Http,
                command = "",
                args = emptyList(),
                url = url,
                env = emptyList(),
                headers = entries(def["headers"] ?: def["http_headers"]),
                others = others
            )
        }
        val args = (def["args"] as? JsonArray)?.mapNotNull { it.asString() }.orEmpty()
        val command = when (val c = def["command"]) {
            null, JsonNull -> ""
            is JsonPrimitive -> c.asString() ?: c.content
            else -> c.toString()
        }
        return McpPastedServer(
            name = name,
            transport = McpTransport.Stdio,
            command = if (commandList != null) commandList.firstOrNull().orEmpty() else command,
            args = commandList?.drop(1) ?: args,
            url = "",
            env = entries(def["env"] ?: def["environment"]),
            headers = emptyList(),
            others = others
        )
    }

    private fun lenient(text: String): JsonElement? = try {
        Json.parseToJsonElement(text.replace(TRAILING_COMMA, "\$1"))
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }

    /**
     * A server from a pasted snippet: `{"mcpServers": {"name": {…}}}` (Claude Code,
     * Cursor, Gemini), `{"servers": …}` (VS Code), `{"mcp": …}` (OpenCode), a bare
     * `{"name": {…}}`, or one definition on its own. Null when it holds none.
     */
    fun parseServerJson(text: String): McpPastedServer? {
        val trimmed = text.trimmingWhitespace()
        val v = lenient(trimmed) ?: lenient("{${trimmed.replace(END_COMMA, "")}}") ?: return null
        val top = v as? JsonObject ?: return null
        if (isServer(top)) return serverOf(top, null, 0)
        val map = listOf(top["mcpServers"], top["servers"], top["mcp"], top["mcp_servers"], top)
            .firstOrNull { m -> m is JsonObject && m.values.any(::isServer) } as? JsonObject
            ?: return null
        val named = map.entries.filter { isServer(it.value) }
        val (name, def) = named.first()
        return serverOf(def as JsonObject, name, named.size - 1)
    }

    private val ADD_FLAGS_WITH_VALUE = setOf(
        "-s", "--scope", "-t", "--transport", "-e", "--env", "-H", "--header", "--url",
        "--bearer-token-env-var", "--timeout", "--description", "--include-tools",
        "--exclude-tools", "--client-id", "--callback-port"
    )

    /** `claude mcp add`, `codex mcp add` or `gemini mcp add`, as a README shows it. */
    fun fromAddCommand(line: String): McpPastedServer? {
        val words = splitCommandLine(line.trimmingWhitespace())
        val cli = words.firstOrNull().orEmpty().split('/', '\\')
            .lastOrNull { it.isNotEmpty() }
            .orEmpty()
        val add = words.getOrNull(1) == "mcp" && words.getOrNull(2) == "add"
        if (cli !in setOf("claude", "codex", "gemini") || !add) return null
        val env = mutableListOf<McpPastedEntry>()
        val headers = mutableListOf<McpPastedEntry>()
        val positional = mutableListOf<String>()
        var transport: McpTransport? = null
        var url = ""
        var i = 3

        // Once the name and a command are in, the rest are the command's own words;
        // flags can still follow a URL.
        fun commandStarted() = positional.size >= 2 && !URL_START.containsMatchIn(positional[1])
        while (i < words.size && !commandStarted()) {
            val w = words[i]
            if (w == "--") {
                i++
                break
            }
            val eq = w.indexOf('=')
            val (flag, inline) = if (w.startsWith("--") && eq >= 0) {
                w.substring(0, eq) to w.substring(eq + 1)
            } else {
                w to null
            }
            if (flag !in ADD_FLAGS_WITH_VALUE) {
                if (!w.startsWith("-")) positional.add(w)
                i++
                continue
            }
            val value = inline ?: words.getOrNull(++i).orEmpty()
            when (flag) {
                "-e", "--env" -> ASSIGNMENT.find(value)?.let {
                    env.add(McpPastedEntry(it.groupValues[1], it.groupValues[2]))
                }

                "-H", "--header" -> {
                    val at = value.indexOf(':')
                    if (at > 0) {
                        headers.add(
                            McpPastedEntry(
                                value.substring(0, at).trimmingWhitespace(),
                                value.substring(at + 1).trimmingWhitespace()
                            )
                        )
                    }
                }

                "-t", "--transport" -> transport = when (value) {
                    "sse" -> McpTransport.Sse
                    "http" -> McpTransport.Http
                    else -> McpTransport.Stdio
                }

                "--url" -> url = value

                "--bearer-token-env-var" ->
                    headers.add(McpPastedEntry("Authorization", "Bearer \${$value}"))
            }
            i++
        }
        val rest = (positional + words.drop(i)).toMutableList()
        val name = rest.removeFirstOrNull()
        val urlFirst = rest.isNotEmpty() && URL_START.containsMatchIn(rest[0])
        if (url.isEmpty() && urlFirst && transport != McpTransport.Stdio) {
            url = rest.removeAt(0)
        }
        if (url.isNotEmpty()) {
            return McpPastedServer(
                name = name,
                transport = if (transport ==
                    McpTransport.Sse
                ) {
                    McpTransport.Sse
                } else {
                    McpTransport.Http
                },
                command = "",
                args = emptyList(),
                url = url,
                env = emptyList(),
                headers = headers,
                others = 0
            )
        }
        if (rest.isEmpty()) return null
        return McpPastedServer(
            name,
            McpTransport.Stdio,
            rest[0],
            rest.drop(1),
            "",
            env,
            emptyList(),
            0
        )
    }

    /** What went into [old] to make [new]: all of it when nothing was kept. */
    fun inserted(old: String, new: String): String {
        if (new.length <= old.length) return ""
        var start = 0
        while (start < old.length && old[start] == new[start]) start++
        var end = 0
        while (end < old.length - start &&
            old[old.length - 1 - end] == new[new.length - 1 - end]
        ) {
            end++
        }
        return new.substring(start, new.length - end)
    }

    /** Anything pasted that describes a whole server: JSON, or an `mcp add` line. */
    fun parsePasted(text: String): McpPastedServer? {
        val trimmed = text.trimmingWhitespace()
        val json = trimmed.startsWith("{") || trimmed.startsWith("\"")
        return if (json) parseServerJson(text) else fromAddCommand(text)
    }
}
