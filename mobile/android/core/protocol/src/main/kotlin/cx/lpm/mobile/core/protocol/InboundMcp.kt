package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.McpServerForm
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.reqIdString

/** Replies to the MCP server verbs, and the push that one changed. */
sealed interface McpServersInbound : Inbound {
    /**
     * A reply, paired with its request by [reqId]: the list after `mcpServers` and every
     * change, one server's [form] after `mcpServer`. On failure [error] holds the
     * sentence to show, or "modified" for a file changed since the form was read.
     */
    data class Reply(
        val reqId: String,
        val servers: McpServerList? = null,
        val form: McpServerForm? = null,
        val error: String? = null
    ) : McpServersInbound

    /** A server changed: `project` is "" for a global one. */
    data class Changed(val project: String) : McpServersInbound
}

private const val MCP_UNREACHABLE = "Couldn't reach the MCP servers on the Mac."

internal val mcpParsers = parsers {
    for (verb in listOf(
        "mcpServers",
        "mcpServer",
        "mcpServerSave",
        "mcpServerRemove",
        "mcpServerEnabled"
    )) {
        put(verb) { o ->
            McpServersInbound.Reply(
                reqId = o["reqId"].reqIdString(),
                servers = if (o.ok) o.obj("servers")?.let(McpServerList::parse) else null,
                form = if (o.ok) o.obj("form")?.let(McpServerForm::parse) else null,
                error = o.failure(MCP_UNREACHABLE)
            )
        }
    }
    put("mcpServersChanged") { o -> McpServersInbound.Changed(o.str("project")) }
}
