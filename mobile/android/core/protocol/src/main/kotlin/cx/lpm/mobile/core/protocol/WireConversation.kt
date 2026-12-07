package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.put

/** An agent tab's conversation. Only for a Mac whose `features` has "agentConversation". */
sealed interface WireConversation {
    /** Its newest answers, from a Mac with "agentAnswers". */
    fun answers(id: String, project: String, limit: Int, reqId: String): String = frame("answers") {
        put("id", id)
        put("project", project)
        put("limit", limit)
        put("reqId", reqId)
    }

    // A subagent's own conversation goes by the call that sent it off, under `agent`,
    // from a Mac with "conversationAgents".
    fun conversationWatch(id: String, project: String, agent: String? = null): String =
        frame("conversationWatch") {
            put("id", id)
            put("project", project)
            agent?.let { put("agent", it) }
        }

    fun conversationUnwatch(id: String, agent: String? = null): String =
        frame("conversationUnwatch") {
            put("id", id)
            agent?.let { put("agent", it) }
        }

    fun conversationPage(
        id: String,
        project: String,
        before: String,
        reqId: String,
        agent: String? = null
    ): String = frame("conversationPage") {
        put("id", id)
        put("project", project)
        put("before", before)
        put("reqId", reqId)
        agent?.let { put("agent", it) }
    }

    fun conversationDetail(
        id: String,
        project: String,
        item: String,
        reqId: String,
        agent: String? = null
    ): String = frame("conversationDetail") {
        put("id", id)
        put("project", project)
        put("item", item)
        put("reqId", reqId)
        agent?.let { put("agent", it) }
    }

    /** An image attached to a prompt, from a Mac with "conversationImages". */
    fun conversationImage(
        id: String,
        project: String,
        item: String,
        index: Int,
        reqId: String,
        agent: String? = null
    ): String = frame("conversationImage") {
        put("id", id)
        put("project", project)
        put("item", item)
        put("index", index)
        put("reqId", reqId)
        agent?.let { put("agent", it) }
    }

    /** What Claude Code's /status says in a tab, from a Mac with "agentStatus". */
    fun agentStatus(project: String, terminalId: String, reqId: String): String =
        frame("agentStatus") {
            put("project", project)
            put("terminalId", terminalId)
            put("reqId", reqId)
        }
}
