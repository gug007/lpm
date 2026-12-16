package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.data.push.LiveSnapshot
import cx.lpm.mobile.core.data.widget.widgetAsk
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.agentProviderLabel
import cx.lpm.mobile.core.watch.WatchWorker
import cx.lpm.mobile.core.watch.WatchWorking

/**
 * What this phone knows of every Mac's agents, for the watch (iOS `WatchAgents`): who
 * waits on you and who is at work, each with when that was last known true. The Mac on
 * screen is live. Any other is read from the newest of what it last said: the rows the
 * Agents widget keeps (the list as the app left it, then each alert and withdrawal
 * since), or the Mac's last push to its live card, which names its agents whole.
 * `answered` is when the watch's last answers went.
 */
internal class WatchAgents(
    macs: List<AgentWidgetMac>,
    live: AgentWidgetMac? = null,
    pushed: Map<String, LiveSnapshot> = emptyMap(),
    answered: Map<AgentId, Long> = emptyMap(),
    private val now: Long
) {
    data class AgentId(val macId: String, val project: String, val key: String) {
        override fun toString(): String = listOf(macId, project, key).joinToString("\u0000")
    }

    data class Agent(val macId: String, val row: AgentWidgetRow, val asOf: Long) {
        val id: AgentId get() = AgentId(macId, row.project, row.key)

        /** The project, as the Mac's sidebar names it. */
        val project: String get() = row.projectLabel ?: row.project
    }

    private data class Reading(
        val macId: String,
        /** When the list as a whole was true. */
        val asOf: Long,
        val agents: List<Agent>,
        val live: Boolean = false,
        /** Waiting or at work too, counted by a live card push but not named. */
        val moreWaiting: Int = 0,
        val moreWorking: Int = 0
    )

    private val readings: List<Reading> = buildList {
        macs.filter { it.id != live?.id }.forEach { add(reading(it, pushed[it.id])) }
        val known = macs.map { it.id } + listOfNotNull(live?.id)
        (pushed - known.toSet()).forEach { (id, snapshot) ->
            add(reading(AgentWidgetMac(id, emptyList()), snapshot))
        }
        live?.let { mac ->
            val agents = mac.rows.map { Agent(mac.id, it.after(answered, mac.id), now) }
            add(Reading(mac.id, now, agents, live = true))
        }
    }

    /** The agents waiting on you, the newest wait first. */
    val waiting: List<Agent> = readings.flatMap { it.agents }
        .filter { it.row.state == AgentState.NeedsYou && now - it.asOf < WAIT_KEPT_FOR_MS }
        .sortedByDescending { it.row.since ?: 0 }

    /** The agents at work, the longest at it first; null with none. */
    val working: WatchWorking? = run {
        val agents = readings.flatMap { it.agents }
            .filter { it.row.state == AgentState.Working }
            .sortedWith(
                compareBy<Agent> {
                    it.row.since ?: Long.MAX_VALUE
                }.thenBy { it.row.project }.thenBy { it.row.key }
            )
            .map { WatchWorker(it.id.toString(), it.project, it.row.title, it.row.since, it.asOf) }
        val uncounted = readings.filter {
            it.moreWorking > 0 && now - it.asOf < WatchWorking.KEPT_FOR_MS
        }
        val more = uncounted.minOfOrNull { it.asOf }?.let { asOf ->
            WatchWorking.More(uncounted.sumOf { it.moreWorking }, asOf)
        }
        WatchWorking(agents, more).at(now)
    }

    /**
     * Whether the Mac has said since [at] that this agent is past what a notification
     * announced: its wait was answered, or it took up work again after a finish.
     */
    fun movedOn(macId: String?, project: String, key: String, blocks: Boolean, at: Long): Boolean {
        val reading = readings.firstOrNull {
            if (macId.isNullOrEmpty()) it.live else it.macId == macId
        } ?: return false
        if (!reading.live && reading.asOf <= at) return false
        val state = reading.agents
            .firstOrNull { it.row.project == project && it.row.key == key }?.row?.state
            ?: return blocks && reading.moreWaiting == 0
        return if (blocks) {
            state != AgentState.NeedsYou
        } else {
            state == AgentState.Working || state == AgentState.NeedsYou
        }
    }

    private fun AgentWidgetRow.after(answered: Map<AgentId, Long>, macId: String): AgentWidgetRow {
        if (state != AgentState.NeedsYou) return this
        val at = answered[AgentId(macId, project, key)] ?: return this
        if (at < (since ?: 0) || now - at >= ANSWERED_FOR_MS) return this
        return copy(state = AgentState.Working, since = at)
    }

    companion object {
        /**
         * A wait no one has withdrawn. The Mac's word that it's over reaches a phone
         * within six hours or never (PROTOCOL.md, Withdrawing notifications).
         */
        const val WAIT_KEPT_FOR_MS = 6 * 60 * 60_000L

        /** The live Mac takes a moment to say an answered agent went on. */
        private const val ANSWERED_FOR_MS = 10_000L

        private fun reading(mac: AgentWidgetMac, pushed: LiveSnapshot?): Reading {
            val listed = mac.listedAt ?: 0
            val sent = pushed?.ts
            if (pushed == null || sent == null || sent <= listed) {
                return Reading(
                    mac.id,
                    listed,
                    mac.rows.map { Agent(mac.id, it, maxOf(listed, it.changedAt)) }
                )
            }
            val named = pushed.agents.map { agent ->
                val row = agent.row()
                val kept = mac.rows.firstOrNull { it.identity == row.identity }?.ask
                    ?.takeIf { row.state == AgentState.NeedsYou && it.ts >= agent.since }
                if (kept != null) row.copy(ask = kept) else row
            }
            // An alert, an answer from this phone or a withdrawal that came after that push.
            val later = mac.rows.filter { it.changedAt > sent }
            val standing = named.filterNot { row ->
                (mac.cleared[row.identity] ?: 0) > sent ||
                    later.any { it.identity == row.identity }
            }
            val agents = (standing + later)
                .map { Agent(mac.id, it, maxOf(sent, it.changedAt)) }
            val moreWaiting = pushed.waiting - named.count { it.state == AgentState.NeedsYou }
            // The waits it counts without naming are the ones the phone already had.
            val unnamed = mac.rows
                .filter { row ->
                    row.state == AgentState.NeedsYou &&
                        agents.none { it.row.identity == row.identity }
                }
                .take(maxOf(0, moreWaiting))
                .map { Agent(mac.id, it, maxOf(listed, it.changedAt)) }
            return Reading(
                macId = mac.id,
                asOf = sent,
                agents = agents + unnamed,
                moreWaiting = maxOf(0, moreWaiting),
                moreWorking = maxOf(
                    0,
                    pushed.working - named.count { it.state == AgentState.Working }
                )
            )
        }

        private val AgentWidgetRow.changedAt: Long get() = until ?: since ?: 0

        private fun LiveSnapshot.Agent.row(): AgentWidgetRow {
            val began = if (state == AgentState.Working && turnStart > 0) turnStart else since
            return AgentWidgetRow(
                project = project,
                key = key,
                terminalId = terminalId.ifEmpty { null },
                title = terminal.ifEmpty { agentProviderLabel(key) },
                state = state,
                since = began.takeIf { it > 0 },
                until = endedAt.takeIf { it > 0 },
                ask = ask?.widgetAsk(since),
                projectLabel = projectLabel.ifEmpty { null }
            )
        }
    }
}
