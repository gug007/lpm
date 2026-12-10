package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpServerInput
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** MCP servers: the list, one server's form, and the changes. Every reply echoes `reqId`. */
sealed interface WireMcp {
    fun mcpServers(project: String, reqId: String): String = frame("mcpServers") {
        put("project", project)
        put("reqId", reqId)
    }

    fun mcpServer(project: String, key: String, reqId: String): String = frame("mcpServer") {
        put("project", project)
        put("key", key)
        put("reqId", reqId)
    }

    fun mcpServerSave(project: String, server: McpServerInput, reqId: String): String =
        frame("mcpServerSave") {
            put("project", project)
            put("server", server.wire)
            put("reqId", reqId)
        }

    /** [base] is each source's fingerprint, so a file changed since is refused. */
    fun mcpServerRemove(
        project: String,
        key: String,
        base: Map<String, String>,
        reqId: String
    ): String = frame("mcpServerRemove") {
        put("project", project)
        put("key", key)
        putJsonObject("base") { base.forEach { (k, v) -> put(k, v) } }
        put("reqId", reqId)
    }

    /** The row's switch, or with [agent] only that agent's (Codex: every project). */
    fun mcpServerEnabled(
        project: String,
        key: String,
        on: Boolean,
        agent: McpAgent?,
        reqId: String
    ): String = frame("mcpServerEnabled") {
        put("project", project)
        put("key", key)
        put("on", on)
        if (agent != null) put("agent", agent.wire)
        put("reqId", reqId)
    }
}
