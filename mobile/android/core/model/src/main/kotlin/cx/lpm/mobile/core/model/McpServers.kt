package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

// MCP servers as the Skills screen's second view shows them (PROTOCOL.md, MCP servers):
// what `mcpServers` answers, and what the edit screen loads and sends back. A value
// written in an agent's file never comes here; the form only learns that one is there,
// and sends null to keep it. The desktop's mcpServers.ts, iOS McpServers.swift.

enum class McpAgent(val wire: String) {
    Claude("claude"),
    Codex("codex");

    companion object {
        fun of(wire: String?): McpAgent? = entries.firstOrNull { it.wire == wire }
    }
}

enum class McpGroup(val wire: String) {
    Project("project"),
    Global("global");

    companion object {
        fun of(wire: String?): McpGroup = if (wire == Project.wire) Project else Global
    }
}

enum class McpTransport(val wire: String) {
    Stdio("stdio"),
    Http("http"),
    Sse("sse");

    companion object {
        fun of(wire: String?): McpTransport? = entries.firstOrNull { it.wire == wire }
    }
}

/** What a row's switch changes, for its label. */
enum class McpSwitch { OnHere, OffHere, OnEverywhere, OffEverywhere, Fixed, NoProject }

/** [turnedDown]: refused in Claude Code, not just waiting to be allowed. */
data class McpProblem(
    val kind: String,
    val text: String,
    val turnedDown: Boolean = false,
    /** `missing`: the program that isn't on the computer, as the server's file names it. */
    val program: String? = null
)

/** One agent a server runs in; [everywhere]: its switch changes every project (Codex). */
data class McpAgentState(
    val agent: McpAgent,
    val on: Boolean,
    val everywhere: Boolean,
    val scope: String
)

data class McpSource(
    val id: String,
    val agent: McpAgent,
    val scope: String,
    val account: String,
    val path: String,
    val on: Boolean,
    val fingerprint: String
) {
    /** The file from the project's folder, or from ~. */
    val file: String
        get() = when {
            scope != "project" -> path.replace(HOME, "~")
            agent == McpAgent.Claude -> ".mcp.json"
            else -> ".codex/config.toml"
        }

    private companion object {
        // The folders every account on the computer shares sit beside the homes, and are nobody's.
        val HOME = Regex(
            "^(?:/(?:Users/(?!Shared(?:/|$))|home/)[^/]+" +
                "|[A-Za-z]:[\\\\/]Users[\\\\/](?!Public(?:[\\\\/]|$))[^\\\\/]+)"
        )
    }
}

/** The agents a server's switch covers, [everywhere] in every project. */
data class McpReach(val agents: List<McpAgent>, val everywhere: Boolean)

data class McpServerRow(
    val key: String,
    val name: String,
    val group: McpGroup,
    val transport: McpTransport?,
    val detail: String,
    val envKeys: List<String>,
    val headerKeys: List<String>,
    val on: Boolean,
    val switchable: Boolean,
    val everywhere: Boolean,
    val agents: List<McpAgentState>,
    val sources: List<McpSource>,
    val problem: McpProblem?,
    val editable: Boolean
) {
    /** Search matches the name, how it's reached, and its variables' and headers' names. */
    fun matches(query: String): Boolean {
        val q = query.trimmingWhitespace().lowercase()
        if (q.isEmpty()) return true
        return (listOf(name, detail) + envKeys + headerKeys).any { q in it.lowercase() }
    }

    fun switch(hasProject: Boolean): McpSwitch = when {
        !switchable -> if (hasProject) McpSwitch.Fixed else McpSwitch.NoProject
        everywhere -> if (on) McpSwitch.OnEverywhere else McpSwitch.OffEverywhere
        else -> if (on) McpSwitch.OnHere else McpSwitch.OffHere
    }

    /**
     * The agents the switch leaves alone, because theirs covers every project:
     * switched from the row's menu instead.
     */
    val everywhereAgents: List<McpAgentState>
        get() = if (everywhere) {
            emptyList()
        } else {
            agents.filter {
                it.everywhere &&
                    it.agent == McpAgent.Codex
            }
        }

    /**
     * The agents its own switch covers, or with [agent] that one's alone, and whether in
     * every project.
     */
    fun switchReaches(agent: McpAgent?): McpReach = if (agent != null) {
        McpReach(listOf(agent), everywhere = true)
    } else {
        McpReach(
            agents.filter { everywhere || !it.everywhere }.map { it.agent },
            everywhere
        )
    }

    /** The files the server is in, each once, as their reader would find them. */
    val files: List<String>
        get() = sources.map { it.file }.distinct()

    /** Each source's fingerprint, so a remove refuses a file changed since. */
    val base: Map<String, String>
        get() = buildMap { sources.forEach { putIfAbsent(it.id, it.fingerprint) } }

    companion object {
        fun parse(o: JsonObject): McpServerRow = McpServerRow(
            key = o.str("key"),
            name = o.str("name"),
            group = McpGroup.of(o.string("group")),
            transport = McpTransport.of(o.string("transport")),
            detail = o.str("detail"),
            envKeys = o.strings("envKeys").orEmpty(),
            headerKeys = o.strings("headerKeys").orEmpty(),
            on = o.bool("on") ?: false,
            switchable = o.bool("switchable") ?: false,
            everywhere = o.bool("everywhere") ?: false,
            agents = o.objects("agents").orEmpty().mapNotNull { a ->
                McpAgent.of(a.string("agent"))?.let {
                    McpAgentState(
                        it,
                        a.bool("on") ?: false,
                        a.bool("everywhere") ?: false,
                        a.str("scope")
                    )
                }
            },
            sources = o.objects("sources").orEmpty().mapNotNull { s ->
                McpAgent.of(s.string("agent"))?.let {
                    McpSource(
                        id = s.str("id"),
                        agent = it,
                        scope = s.str("scope"),
                        account = s.str("account"),
                        path = s.str("path"),
                        on = s.bool("on") ?: false,
                        fingerprint = s.str("fingerprint")
                    )
                }
            },
            problem = o.obj("problem")?.let {
                McpProblem(
                    it.str("kind"),
                    it.str("text"),
                    it.bool("turnedDown") ?: false,
                    it.string("program")
                )
            },
            editable = o.bool("editable") ?: false
        )
    }
}

data class McpServerList(
    val hasProject: Boolean,
    val unsupported: String?,
    val servers: List<McpServerRow>,
    val errors: List<String>,
    val claudeTrusted: Boolean,
    val codexTrusted: Boolean
) {
    fun rows(group: McpGroup): List<McpServerRow> = servers.filter { it.group == group }

    companion object {
        fun parse(o: JsonObject): McpServerList = McpServerList(
            hasProject = o.bool("hasProject") ?: false,
            unsupported = o.string("unsupported"),
            servers = o.list("servers", McpServerRow::parse),
            errors = o.strings("errors").orEmpty(),
            claudeTrusted = o.bool("claudeTrusted") ?: false,
            codexTrusted = o.bool("codexTrusted") ?: false
        )
    }
}

data class McpFormEntry(
    val key: String,
    val value: String?,
    val fromShell: String?,
    val hidden: Boolean
) {
    companion object {
        fun parse(o: JsonObject) = McpFormEntry(
            o.str("key"),
            o.string("value"),
            o.string("fromShell"),
            o.bool("hidden") ?: false
        )
    }
}

data class McpServerForm(
    val key: String,
    val name: String,
    val group: McpGroup,
    val private: Boolean,
    val transport: McpTransport,
    val command: String,
    val args: List<String>,
    val url: String,
    val env: List<McpFormEntry>,
    val headers: List<McpFormEntry>,
    val agents: List<McpAgent>,
    val base: Map<String, String>,
    val json: String
) {
    companion object {
        fun parse(o: JsonObject) = McpServerForm(
            key = o.str("key"),
            name = o.str("name"),
            group = McpGroup.of(o.string("group")),
            private = o.bool("private") ?: false,
            transport = McpTransport.of(o.string("transport")) ?: McpTransport.Stdio,
            command = o.str("command"),
            args = o.strings("args").orEmpty(),
            url = o.str("url"),
            env = o.list("env", McpFormEntry::parse),
            headers = o.list("headers", McpFormEntry::parse),
            agents = o.strings("agents").orEmpty().mapNotNull(McpAgent::of),
            base = o.stringMap("base").orEmpty(),
            json = o.str("json")
        )
    }
}

data class McpEntryInput(
    val key: String,
    val value: String?,
    val fromShell: String?,
    val was: String?
) {
    val wire: JsonObject
        get() = buildJsonObject {
            put("key", key)
            put("value", value)
            put("fromShell", fromShell)
            put("was", was)
        }
}

data class McpServerInput(
    val name: String,
    val previous: String?,
    val group: McpGroup,
    val private: Boolean,
    val transport: McpTransport,
    val command: String,
    val args: List<String>,
    val url: String,
    val env: List<McpEntryInput>,
    val headers: List<McpEntryInput>,
    val agents: List<McpAgent>,
    val base: Map<String, String>
) {
    val wire: JsonObject
        get() = buildJsonObject {
            put("name", name)
            put("previous", previous?.let(::JsonPrimitive) ?: JsonNull)
            put("group", group.wire)
            put("private", private)
            put("transport", transport.wire)
            put("command", command)
            putJsonArray("args") { args.forEach { add(JsonPrimitive(it)) } }
            put("url", url)
            put("env", JsonArray(env.map { it.wire }))
            put("headers", JsonArray(headers.map { it.wire }))
            putJsonArray("agents") { agents.forEach { add(JsonPrimitive(it.wire)) } }
            putJsonObject("base") { base.forEach { (k, v) -> put(k, v) } }
        }
}

private fun JsonObject.str(key: String): String = string(key).orEmpty()
