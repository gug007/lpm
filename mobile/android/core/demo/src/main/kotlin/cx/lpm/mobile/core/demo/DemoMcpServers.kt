package cx.lpm.mobile.core.demo

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * MCP servers in Demo Mode (`mcpServers`, `mcpServer`, `mcpServerSave`, `mcpServerRemove`,
 * `mcpServerEnabled`), by the rules the Mac keeps: the global ones every project lists and
 * each project's own, Claude Code switched per project and Codex everywhere, and values
 * written in the file never leaving here. The desktop demo's commands/mcpServers.ts (iOS
 * DemoMcpServers.swift).
 */

/** A value as an agent's file holds it: read from the shell (`${NAME}`), or text. */
internal data class DemoMcpValue(val shell: String? = null, val text: String? = null) {
    val literal: Boolean get() = shell == null && "\${" !in text.orEmpty()
    val written: String get() = shell?.let { "\${$it}" } ?: text.orEmpty()
}

internal data class DemoMcpServer(
    val name: String,
    val group: String,
    val private: Boolean = false,
    val transport: String = "stdio",
    val command: String = "",
    val args: List<String> = emptyList(),
    val url: String = "",
    val env: List<Pair<String, DemoMcpValue>> = emptyList(),
    val headers: List<Pair<String, DemoMcpValue>> = emptyList(),
    val agents: List<String> = listOf("claude", "codex"),
    /** Every Claude Code account has it, as a save leaves it. */
    val everyAccount: Boolean = true,
    /** Codex's own `enabled`, which covers every project. */
    val codexOn: Boolean = true,
    val version: Int = 1
)

internal val MCP_GLOBAL_SEED = listOf(
    DemoMcpServer(
        name = "context7",
        group = "global",
        command = "npx",
        args = listOf("-y", "@upstash/context7-mcp")
    ),
    DemoMcpServer(
        name = "figma",
        group = "global",
        transport = "http",
        url = "https://mcp.figma.com/mcp",
        headers = listOf("Authorization" to DemoMcpValue(text = "Bearer \${FIGMA_TOKEN}")),
        everyAccount = false
    ),
    DemoMcpServer(
        name = "playwright",
        group = "global",
        command = "npx",
        args = listOf("@playwright/mcp@latest"),
        agents = listOf("codex")
    )
)

internal val MCP_PROJECT_SEED = DemoMcpServer(
    name = "postgres",
    group = "project",
    command = "npx",
    args = listOf("-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost:5432/dev"),
    env = listOf(
        "PGUSER" to DemoMcpValue(text = "dev"),
        "PGPASSWORD" to DemoMcpValue(text = "demo-password-not-real")
    ),
    agents = listOf("claude")
)

private val MCP_VERBS =
    listOf("mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled")
private const val SOME_ACCOUNTS =
    "Only in some of your Claude Code accounts. Save it to add it to all of them."

/** The programs the sample Mac has. */
private val INSTALLED = setOf("npx", "node", "npm", "bunx", "docker", "python3")
private val SECRET_KEY = Regex("key|token|secret|pass|auth", RegexOption.IGNORE_CASE)

internal fun DemoServer.registerMcpServerHandlers() {
    for (verb in MCP_VERBS) {
        register(verb) { o -> answerMcp(verb, o) }
    }
}

private fun DemoServer.answerMcp(verb: String, o: Dict) {
    val project = o.string("project").orEmpty()
    val reply = commandReply(verb, project, o) { mcpReply(verb, project, o) }
    pushAfter(0.2, reply)
    if (reply["ok"] != true || verb == "mcpServers" || verb == "mcpServer") return
    pushAfter(0.2, mapOf("t" to "mcpServersChanged", "project" to project))
}

private fun DemoServer.mcpReply(verb: String, p: String, o: Dict): Dict {
    val key = o.string("key").orEmpty()
    when (verb) {
        "mcpServer" -> return mapOf("form" to mcpForm(p, key))

        "mcpServerSave" -> mcpSave(p, o.dict("server") ?: emptyMap())

        "mcpServerRemove" -> {
            val (group, index) = mcpFind(p, key)
            mcpEdit(p, group) { it.removeAt(index) }
        }

        "mcpServerEnabled" -> mcpSetOn(p, key, o.bool("on") == true, o.string("agent"))
    }
    return mapOf("servers" to mcpList(p))
}

// State

/** The project's own servers, null outside a project. */
private fun DemoServer.mcpOwn(p: String): List<DemoMcpServer>? {
    if (p.isEmpty() || world.projectIndex(p) == null) return null
    return world.mcpProjects[p] ?: listOf(MCP_PROJECT_SEED)
}

private fun DemoServer.mcpServers(p: String, group: String): List<DemoMcpServer> =
    if (group == "global") world.mcpGlobal else mcpOwn(p).orEmpty()

private fun DemoServer.mcpEdit(
    p: String,
    group: String,
    change: (MutableList<DemoMcpServer>) -> Unit
) {
    if (group == "global") {
        world.mcpGlobal = world.mcpGlobal.toMutableList().also(change)
    } else {
        val own = mcpOwn(p) ?: return
        world.mcpProjects[p] = own.toMutableList().also(change)
    }
}

private fun DemoServer.mcpFind(p: String, key: String): Pair<String, Int> {
    val parts = key.split(":", limit = 2)
    val group = if (parts[0] == "global") "global" else "project"
    val name = parts.getOrElse(1) { "" }
    val index = mcpServers(p, group).indexOfFirst { it.name == name }
    if (index < 0) throw DemoCommandError("That server isn't there any more.")
    return group to index
}

// What the phone reads

private fun DemoServer.mcpOn(p: String, s: DemoMcpServer, agent: String): Boolean =
    if (agent == "codex") s.codexOn else s.name !in world.mcpClaudeOff[p].orEmpty()

private fun mcpScope(s: DemoMcpServer): String = when {
    s.group == "global" -> "user"
    s.private -> "local"
    else -> "project"
}

private fun DemoServer.mcpSources(p: String, s: DemoMcpServer): List<Dict> {
    val root = "~/dev/$p"
    val scope = mcpScope(s)
    return s.agents.map { agent ->
        val path = when {
            s.group == "global" -> if (agent ==
                "claude"
            ) {
                "~/.claude.json"
            } else {
                "~/.codex/config.toml"
            }

            agent != "claude" -> "$root/.codex/config.toml"

            s.private -> "~/.claude.json"

            else -> "$root/.mcp.json"
        }
        val account = if (agent == "claude" && scope != "project") "default" else ""
        mapOf(
            "id" to "$agent:$scope:$account",
            "agent" to agent,
            "scope" to scope,
            "account" to account,
            "path" to path,
            "on" to mcpOn(p, s, agent),
            "fingerprint" to "v${s.version}"
        )
    }
}

private fun DemoServer.mcpRow(p: String, s: DemoMcpServer): Dict {
    val hasProject = mcpOwn(p) != null
    val claudeHere = { agent: String -> agent == "claude" && hasProject }
    val switched = s.agents.filter { claudeHere(it) || it == "codex" }
    val here = switched.filter { claudeHere(it) || s.group == "project" }
    val targets = here.ifEmpty { switched }
    val program = s.command.trim().substringBefore(' ')
    val missing = s.transport == "stdio" && program.isNotEmpty() && program !in INSTALLED &&
        s.agents.any { mcpOn(p, s, it) }
    val literal = (s.env + s.headers).firstOrNull { (k, v) ->
        v.literal &&
            SECRET_KEY.containsMatchIn(k)
    }
    return mapOf(
        "key" to "${s.group}:${s.name}",
        "name" to s.name,
        "group" to s.group,
        "transport" to s.transport,
        "detail" to
            if (s.transport == "stdio") (listOf(s.command) + s.args).joinToString(" ") else s.url,
        "envKeys" to s.env.map { it.first },
        "headerKeys" to s.headers.map { it.first },
        "on" to (targets.isEmpty() || targets.all { mcpOn(p, s, it) }),
        "switchable" to targets.isNotEmpty(),
        "everywhere" to (targets.isNotEmpty() && here.isEmpty()),
        "agents" to s.agents.map { agent ->
            mapOf(
                "agent" to agent,
                "on" to mcpOn(p, s, agent),
                "everywhere" to !(claudeHere(agent) || s.group == "project"),
                "scope" to mcpScope(s)
            )
        },
        "sources" to mcpSources(p, s),
        "problem" to when {
            missing -> mapOf(
                "kind" to "missing",
                "program" to program,
                "text" to "$program isn't installed, so no agent can start this server. " +
                    "Install it, or change the command."
            )

            !s.everyAccount -> mapOf("kind" to "accounts", "text" to SOME_ACCOUNTS)

            literal != null -> mapOf(
                "kind" to "secret",
                "text" to "${literal.first} is written in the file as plain text."
            )

            else -> JsonNull
        },
        "editable" to true
    )
}

internal fun DemoServer.mcpList(p: String): Dict {
    val own = mcpOwn(p)
    val servers = (own.orEmpty() + world.mcpGlobal).sortedWith { a, b ->
        when {
            a.group == b.group -> standardCompare(a.name, b.name)
            a.group == "project" -> -1
            else -> 1
        }
    }
    return mapOf(
        "hasProject" to (own != null),
        "unsupported" to JsonNull,
        "servers" to servers.map { mcpRow(p, it) },
        "errors" to emptyList<String>(),
        "claudeTrusted" to true,
        "codexTrusted" to true
    )
}

private fun DemoServer.mcpForm(p: String, key: String): Dict {
    val (group, index) = mcpFind(p, key)
    val s = mcpServers(p, group)[index]
    val entries = { vals: List<Pair<String, DemoMcpValue>> ->
        vals.map { (k, v) ->
            mapOf(
                "key" to k,
                "value" to if (v.shell != null || v.literal) JsonNull else v.text.orEmpty(),
                "fromShell" to (v.shell ?: JsonNull),
                "hidden" to v.literal
            )
        }
    }
    val shareable = { vals: List<Pair<String, DemoMcpValue>> ->
        val pairs = LinkedHashMap<String, JsonElement>()
        for ((k, v) in vals) {
            pairs[k] =
                JsonPrimitive(if (v.literal) "\${${k.uppercase()}}" else v.written)
        }
        JsonObject(pairs)
    }
    val def = LinkedHashMap<String, JsonElement>()
    def["type"] = JsonPrimitive(s.transport)
    if (s.transport == "stdio") {
        def["command"] = JsonPrimitive(s.command)
        def["args"] = JsonArray(s.args.map(::JsonPrimitive))
        def["env"] = shareable(s.env)
    } else {
        def["url"] = JsonPrimitive(s.url)
        if (s.headers.isNotEmpty()) def["headers"] = shareable(s.headers)
    }
    val json =
        jsText(JsonObject(mapOf("mcpServers" to JsonObject(mapOf(s.name to JsonObject(def))))), 2)
    val base = LinkedHashMap<String, String>()
    for (source in mcpSources(p, s)) {
        base[source.string("id").orEmpty()] =
            source.string("fingerprint").orEmpty()
    }
    return mapOf(
        "key" to key,
        "name" to s.name,
        "group" to s.group,
        "private" to s.private,
        "transport" to s.transport,
        "command" to s.command,
        "args" to s.args,
        "url" to s.url,
        "env" to entries(s.env),
        "headers" to entries(s.headers),
        "agents" to s.agents,
        "base" to base,
        "json" to json
    )
}

// Changes

private fun mcpVals(
    input: List<Dict>,
    old: List<Pair<String, DemoMcpValue>>
): List<Pair<String, DemoMcpValue>> = input.map { e ->
    val key = e.string("key").orEmpty()
    val shell = e.string("fromShell")
    if (shell != null && shell.isNotEmpty()) return@map key to DemoMcpValue(shell = shell)
    e.string("value")?.let { return@map key to DemoMcpValue(text = it) }
    val was = e.string("was") ?: key
    val kept =
        old.firstOrNull { it.first == was } ?: throw DemoCommandError("Type a value for $key.")
    key to kept.second
}

private fun DemoServer.mcpSave(p: String, input: Dict) {
    val previous = input.string("previous")?.ifEmpty { null }
    val before = previous?.let { mcpFind(p, it) }
    val old = before?.let { mcpServers(p, it.first)[it.second] }
    if (old != null &&
        input["base"].asStringMap().orEmpty().values.any { it != "v${old.version}" }
    ) {
        throw DemoCommandError("modified")
    }
    val group = if (input.string("group") == "global") "global" else "project"
    if (group == "project" &&
        mcpOwn(p) == null
    ) {
        throw DemoCommandError("Open a project to add a server to it.")
    }
    val agents = input.strings("agents").orEmpty()
    val transport = input.string("transport") ?: "stdio"
    if ("codex" in agents &&
        transport == "sse"
    ) {
        throw DemoCommandError("Codex doesn't support SSE servers.")
    }
    val name = input.string("name").orEmpty()
    val taken = mcpServers(p, group).withIndex().any { (i, s) ->
        s.name == name && !(before?.first == group && before.second == i)
    }
    if (taken) throw DemoCommandError("Claude Code already has a server named $name there.")
    val next = DemoMcpServer(
        name = name,
        group = group,
        private = input.bool("private") ?: false,
        transport = transport,
        command = input.string("command").orEmpty(),
        args = input.strings("args").orEmpty(),
        url = input.string("url").orEmpty(),
        env = mcpVals(input.dicts("env").orEmpty(), old?.env.orEmpty()),
        headers = mcpVals(input.dicts("headers").orEmpty(), old?.headers.orEmpty()),
        agents = agents,
        codexOn = old?.codexOn ?: true,
        version = (old?.version ?: 0) + 1
    )
    if (before != null) mcpEdit(p, before.first) { it.removeAt(before.second) }
    mcpEdit(p, group) { it.add(next) }
}

private fun DemoServer.mcpSetOn(p: String, key: String, on: Boolean, agent: String?) {
    val (group, index) = mcpFind(p, key)
    val server = mcpServers(p, group)[index]
    val everywhere = mcpRow(p, server)["everywhere"] == true
    if (agent == "codex" || (everywhere && agent == null)) {
        mcpEdit(p, group) { it[index] = it[index].copy(codexOn = on) }
        return
    }
    val off = world.mcpClaudeOff[p].orEmpty()
    world.mcpClaudeOff[p] = if (on) off - server.name else off + server.name
    if (server.group == "project" && "codex" in server.agents) {
        mcpEdit(p, group) { it[index] = it[index].copy(codexOn = on) }
    }
}

/** Foundation's `localizedStandardCompare`: case ignored, runs of digits by their value. */
private fun standardCompare(a: String, b: String): Int {
    val digits = Regex("\\d+|\\D+")
    val x = digits.findAll(a.lowercase()).map { it.value }.toList()
    val y = digits.findAll(b.lowercase()).map { it.value }.toList()
    for (i in 0 until minOf(x.size, y.size)) {
        val (u, v) = x[i] to y[i]
        val c = if (u[0].isDigit() && v[0].isDigit()) {
            u.trimStart('0').length.compareTo(v.trimStart('0').length).takeIf { it != 0 }
                ?: u.trimStart('0').compareTo(v.trimStart('0'))
        } else {
            u.compareTo(v)
        }
        if (c != 0) return c
    }
    return x.size.compareTo(y.size)
}

/** JavaScript's `JSON.stringify(v, null, indent)` (iOS OrderedJSON.text). */
private fun jsText(v: JsonElement, indent: Int, depth: Int = 0): String {
    val pad = { d: Int -> if (indent > 0) "\n" + " ".repeat(indent * d) else "" }
    return when (v) {
        is JsonNull -> "null"

        is JsonPrimitive -> if (v.isString) jsQuoted(v.content) else v.content

        is JsonArray -> if (v.isEmpty()) {
            "[]"
        } else {
            v.joinToString(",", "[", pad(depth) + "]") {
                pad(depth + 1) +
                    jsText(it, indent, depth + 1)
            }
        }

        is JsonObject -> if (v.isEmpty()) {
            "{}"
        } else {
            v.entries.joinToString(",", "{", pad(depth) + "}") { (k, e) ->
                pad(depth + 1) + jsQuoted(k) + (if (indent > 0) ": " else ":") +
                    jsText(e, indent, depth + 1)
            }
        }
    }
}

private fun jsQuoted(s: String): String = buildString {
    append('"')
    for (c in s) {
        when (c) {
            '"' -> append("\\\"")
            '\\' -> append("\\\\")
            '\n' -> append("\\n")
            '\r' -> append("\\r")
            '\t' -> append("\\t")
            '\b' -> append("\\b")
            '\u000C' -> append("\\f")
            else -> if (c.code < 0x20) append("\\u%04x".format(c.code)) else append(c)
        }
    }
    append('"')
}
