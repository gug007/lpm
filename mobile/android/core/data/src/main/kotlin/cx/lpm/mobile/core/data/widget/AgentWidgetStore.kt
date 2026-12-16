package cx.lpm.mobile.core.data.widget

import android.content.Context
import cx.lpm.mobile.core.data.push.PushClear
import cx.lpm.mobile.core.data.push.StatusIdentity
import cx.lpm.mobile.core.data.push.serverIdsMatch
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.AgentWidgetWait
import cx.lpm.mobile.core.model.agentProviderLabel
import cx.lpm.mobile.core.model.keepingAsks
import cx.lpm.mobile.core.model.numberLong
import cx.lpm.mobile.core.model.settled
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.withdrawing
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/** Redraws the Agents widget; the widget module provides it. */
fun interface AgentWidgetSurface {
    fun refresh()
}

/**
 * The Agents widget's data (iOS `AgentWidgetStore`): a file in the app's storage,
 * written while a Mac is live and when a push says an agent moved on, read by the
 * widget. Each change asks the widget to redraw.
 */
@Singleton
class AgentWidgetStore internal constructor(
    private val dir: File,
    private val now: () -> Long = System::currentTimeMillis,
    private val surface: AgentWidgetSurface
) {
    @Inject
    constructor(
        @ApplicationContext context: Context,
        surface: AgentWidgetSurface
    ) : this(context.filesDir, surface = surface)

    private val json = Json { ignoreUnknownKeys = true }
    private val serializer = ListSerializer(AgentWidgetMac.serializer())
    private val file get() = File(dir, FILE)
    private val mutableMacs by lazy { MutableStateFlow(read()) }

    /** Every Mac's agents as last written. */
    val macs: StateFlow<List<AgentWidgetMac>> get() = mutableMacs

    /** Replace one Mac's agents with what the live link shows. */
    fun publish(mac: AgentWidgetMac) = save(mac, confirming = false)

    /**
     * Publish, stamped as seen now even when nothing changed: the app is leaving a
     * live Mac, so a quiet list it last showed still reads as current.
     */
    fun confirm(mac: AgentWidgetMac) = save(mac, confirming = true)

    private fun save(mac: AgentWidgetMac, confirming: Boolean) = update { macs ->
        val index = macs.indexOfFirst { it.id == mac.id }
        val kept = if (index < 0) mac else mac.keepingAsks(macs[index])
        val at = now()
        val seen = kept.copy(seenAt = at, listedAt = at)
        when {
            index < 0 -> macs + seen
            !confirming && macs[index].rows == seen.rows && macs[index].name == mac.name -> null
            else -> macs.toMutableList().also { it[index] = seen }
        }
    }

    /** Forget Macs the phone no longer has. */
    fun remove(ids: Set<String>) = update { macs ->
        macs.filterNot { it.id in ids }.takeIf { it.size != macs.size }
    }

    /** An agent status push: its tab now waits on you, hit a problem, or finished. */
    fun apply(push: JsonObject) {
        val news = AgentPush.parse(push) ?: return
        update { macs -> macs.with(news, now()) }
    }

    /** A withdrawal of statuses the Mac cleared: their rows go too. Whether any did. */
    fun apply(clear: PushClear): Boolean = update { macs ->
        val next = macs.map { mac ->
            val rows = if (serverIdsMatch(mac.id, clear.serverId)) {
                mac.rows.withdrawing { StatusIdentity(it.project, it.key) in clear.entries }
            } else {
                mac.rows
            }
            if (rows == mac.rows) return@map mac
            val at = now()
            val removed = mac.rows.map { it.identity } - rows.map { it.identity }.toSet()
            mac.copy(
                rows = rows,
                seenAt = at,
                cleared = mac.cleared + removed.associateWith { at }
            )
        }
        next.takeIf { it != macs }
    }

    /** How an answer pressed on the widget went, shown on its row. */
    fun answered(answer: AgentWidgetAnswer, outcome: AgentWidgetAnswer.Outcome) = update { macs ->
        macs.settled(answer, outcome, now()).takeIf { it != macs }
    }

    /** How an answer sent from a notification or the watch went, on its wait's row. */
    fun answered(wait: AgentWidgetWait, outcome: AgentWidgetAnswer.Outcome) = update { macs ->
        macs.settled(wait, outcome, now()).takeIf { it != macs }
    }

    @Synchronized
    private fun update(change: (List<AgentWidgetMac>) -> List<AgentWidgetMac>?): Boolean {
        val next = change(mutableMacs.value) ?: return false
        mutableMacs.value = next
        write(next)
        surface.refresh()
        return true
    }

    private fun read(): List<AgentWidgetMac> = try {
        json.decodeFromString(serializer, file.readText())
    } catch (e: IOException) {
        emptyList()
    } catch (e: SerializationException) {
        emptyList()
    }

    private fun write(macs: List<AgentWidgetMac>) {
        val temp = File(dir, "$FILE.tmp")
        try {
            temp.writeText(json.encodeToString(serializer, macs))
            if (!temp.renameTo(file)) temp.delete()
        } catch (e: IOException) {
            temp.delete()
        }
    }

    private companion object {
        const val FILE = "agent-widget.json"
    }
}

/** What an agent status push tells the widget. */
private data class AgentPush(
    val macId: String,
    val project: String,
    val projectLabel: String?,
    val key: String,
    val terminalId: String?,
    val tab: String,
    val state: AgentState,
    val stamp: Long?,
    val ask: AgentWidgetAsk?
) {
    companion object {
        fun parse(o: JsonObject): AgentPush? {
            if ((o.string("target") ?: "terminal") != "terminal") return null
            val state = AgentState.of(o.string("status") ?: return null)
            if (state == AgentState.Idle || state == AgentState.Working) return null
            return AgentPush(
                macId = o.string("serverId")?.takeIf { it.isNotEmpty() } ?: return null,
                project = o.string("project")?.takeIf { it.isNotEmpty() } ?: return null,
                projectLabel = o.string("projectLabel")?.takeIf { it.isNotEmpty() },
                key = o.string("key")?.takeIf { it.isNotEmpty() } ?: return null,
                terminalId = o.string("terminalId")?.takeIf { it.isNotEmpty() },
                tab = o.string("terminal").orEmpty(),
                state = state,
                stamp = o.numberLong("ts"),
                ask = widgetAsk(o)
            )
        }
    }
}

private fun List<AgentWidgetMac>.with(news: AgentPush, now: Long): List<AgentWidgetMac> {
    val mac = firstOrNull { it.id == news.macId } ?: AgentWidgetMac(news.macId, emptyList())
    val previous = mac.rows.firstOrNull { it.project == news.project && it.key == news.key }
    val base = previous ?: AgentWidgetRow(
        project = news.project,
        key = news.key,
        terminalId = news.terminalId,
        title = agentProviderLabel(news.key),
        state = news.state
    )
    // A finished turn reads as how long the work took, from when the agent picked
    // it up; a wait or a problem as how long it has been true.
    val done = news.state == AgentState.Done
    val row = base.copy(
        title = news.tab.ifEmpty { base.title },
        terminalId = news.terminalId ?: base.terminalId,
        state = news.state,
        since = if (done) {
            previous?.takeIf {
                it.state == AgentState.Working
            }?.since
        } else {
            news.stamp
        },
        until = if (done) news.stamp else null,
        ask = news.ask,
        answered = false,
        projectLabel = news.projectLabel ?: base.projectLabel
    )
    val rows = if (previous ==
        null
    ) {
        mac.rows + row
    } else {
        mac.rows.map { if (it === previous) row else it }
    }
    return filterNot { it.id == news.macId } + mac.copy(rows = rows, seenAt = now)
}
