package cx.lpm.mobile.core.model

/** One agent Claude sent off, as the list over the composer shows it. */
data class TrayAgent(
    /** The call that sent it off. */
    val id: String,
    val tool: ConversationTool,
    val at: Long?,
    val state: State
) {
    enum class State { Working, Back, Failed, Stopped }

    val name: String get() = tool.subject.ifEmpty { tool.verb }
}

/**
 * The agent whose own chat shows over a tab's, as the composer needs it: who a message
 * goes to, and whether one can still reach it.
 */
data class OpenAgent(val id: String, val name: String, val working: Boolean) {
    constructor(agent: TrayAgent) : this(
        agent.id,
        agent.name,
        agent.state == TrayAgent.State.Working
    )
}

/** Which agents the list over the composer shows, and how (iOS `ConversationAgentsTray`). */
object ConversationAgentsTray {
    /** What a call sent to the background says until it's back. */
    internal const val AWAY = "in the background"

    /** The most agent lines shown before the ones back fold into "Show N more". */
    const val LINES = 5

    /**
     * Still out: at work, or sent to the background and not back. A call left running by
     * an agent that's no longer live isn't.
     */
    fun isOut(tool: ConversationTool, live: Boolean): Boolean {
        val run = tool.agent ?: return false
        if (run.ended) return false
        return tool.note == AWAY || (tool.state == ConversationTool.State.Running && live)
    }

    /** Shows as running on its card: out, and not failed. */
    fun working(tool: ConversationTool, live: Boolean): Boolean =
        tool.state != ConversationTool.State.Failed && isOut(tool, live)

    fun agent(item: ConversationItem, live: Boolean): TrayAgent? {
        val tool = item.tool?.takeIf { it.agent != null } ?: return null
        return TrayAgent(item.id, tool, item.at, state(tool, live))
    }

    private fun state(tool: ConversationTool, live: Boolean): TrayAgent.State = when {
        isOut(tool, live) -> TrayAgent.State.Working

        tool.state == ConversationTool.State.Failed -> TrayAgent.State.Failed

        // Over by its own transcript, though its call hasn't come back yet.
        tool.state == ConversationTool.State.Running && live -> TrayAgent.State.Back

        tool.agentState == ConversationTool.State.Running -> TrayAgent.State.Stopped

        else -> TrayAgent.State.Back
    }

    /** The agent that sent it off has its report. */
    fun hasReported(tool: ConversationTool): Boolean =
        tool.state == ConversationTool.State.Done && tool.note != AWAY

    /** The agent call [id] among [items], out or not. */
    fun find(items: List<ConversationItem>, id: String, live: Boolean): TrayAgent? =
        items.firstOrNull { it.id == id }?.let { agent(it, live) }

    /** Every agent sent off from the turn the earliest one still out was sent in; none once all are back. */
    fun agents(items: List<ConversationItem>, live: Boolean): List<TrayAgent> {
        val first = items.indexOfFirst { agent(it, live)?.state == TrayAgent.State.Working }
        if (first < 0) return emptyList()
        var start = first
        while (start > 0 && !items[start].startsTurn) start--
        return items.subList(start, items.size).mapNotNull { agent(it, live) }
    }

    /**
     * The lines shown: all of them, or past [LINES], the ones at work and the one open
     * first, then the ones back as room allows, in launch order.
     */
    fun shown(agents: List<TrayAgent>, open: String?, all: Boolean): List<TrayAgent> {
        if (all || agents.size <= LINES) return agents
        val kept = agents.filter {
            it.state == TrayAgent.State.Working || it.id == open
        }.map { it.id }.toMutableSet()
        for (agent in agents) {
            if (kept.size >= LINES) break
            kept += agent.id
        }
        return agents.filter { it.id in kept }
    }

    /** When the first of them was sent: the list's time counts from it. */
    fun since(agents: List<TrayAgent>): Long? = agents.firstOrNull { it.at != null }?.at

    /** The kind most of the agents share, which their lines leave out: only one that differs says its kind. */
    fun sharedKind(agents: List<TrayAgent>): String? {
        val counts = mutableMapOf<String, Int>()
        var most: String? = null
        for (agent in agents) {
            val kind = agent.tool.agent?.kind?.takeIf { it.isNotEmpty() } ?: continue
            val n = (counts[kind] ?: 0) + 1
            counts[kind] = n
            if (most == null || n > (counts[most] ?: 0)) most = kind
        }
        return most
    }

    /**
     * What main, Claude itself, is at while its agents are out: [asking] for an answer, its
     * own or an agent's, else its own step, else "Waiting on 3 agents".
     */
    fun mainStep(
        agents: List<TrayAgent>,
        busy: Boolean,
        activity: String?,
        asking: Boolean = false
    ): String {
        if (asking) return "Waiting for your answer"
        if (busy) return activity ?: "Working"
        val n = agents.count { it.state == TrayAgent.State.Working }
        if (n == 0) return "All agents are back"
        return "Waiting on $n ${if (n == 1) "agent" else "agents"}"
    }

    /**
     * A message for an agent at work, as Claude gets it to pass on: Claude Code has no way
     * in for one typed at the prompt unless the agent was named. One passed on before, back
     * to be sent again, is asked for once.
     */
    fun forwarded(name: String, text: String): String =
        "Pass this message on to the \"$name\" agent with SendMessage, word for word:\n\n" +
            typed(text)

    private val FORWARDED = Regex(
        "^Pass this message on to the \".*\" agent with SendMessage, word for word:\n\n"
    )

    /** The message as it was written, without what asks Claude to pass it on. */
    fun typed(text: String): String = text.replaceFirst(FORWARDED, "")
}

/**
 * An agent's call as its card draws it: one in the background that went quiet was left
 * running, though the call that sent it off came back at once.
 */
val ConversationTool.agentState: ConversationTool.State
    get() = if (note == ConversationAgentsTray.AWAY && agent?.quiet == true) {
        ConversationTool.State.Running
    } else {
        state
    }
