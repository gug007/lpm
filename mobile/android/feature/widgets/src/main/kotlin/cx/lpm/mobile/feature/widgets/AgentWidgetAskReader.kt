package cx.lpm.mobile.feature.widgets

import android.content.Context
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.agentWidgetItems
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged

/**
 * Has the live Mac read what the agent on top of a large Agents widget asks, while one is
 * on the home screen and the app is open (iOS `AppModel.readAgentWidgetAsk`). A CLI can
 * draw its question a moment after it reports the wait, so a read without one is tried
 * again a few times.
 */
class AgentWidgetAskReader @Inject constructor(
    @param:ApplicationContext private val context: Context,
    session: MacSession
) {
    private val dialogs: AgentDialogStore = session.store()

    suspend fun follow(live: Flow<AgentWidgetMac?>) {
        combine(live, ProcessLifecycleOwner.get().lifecycle.currentStateFlow) { mac, state ->
            if (state.isAtLeast(Lifecycle.State.STARTED)) waits(mac) else emptyList()
        }.distinctUntilChanged().collectLatest { waits ->
            if (waits.isNotEmpty() && dialogs.available && showsLarge()) read(waits)
        }
    }

    private suspend fun read(waits: List<AgentWidgetRow>) {
        for (row in waits.take(ASKS_READ)) {
            val terminal = row.terminalId ?: continue
            for (seconds in DELAYS_S) {
                if (dialogs.state.value.widgetRead(terminal, row.key, row.since) != null) break
                dialogs.look(row.project, terminal)
                delay(seconds * 1_000)
            }
            if (dialogs.state.value.widgetAsk(terminal, row.key, row.since) != null) return
        }
    }

    private suspend fun showsLarge(): Boolean {
        val manager = GlanceAppWidgetManager(context)
        return manager.getGlanceIds(AgentListWidget::class.java).any { id ->
            manager.getAppWidgetSizes(id).any { it.height.value >= LARGE_MIN_HEIGHT_DP }
        }
    }

    private companion object {
        /** How many waiting agents are read for one the widget can answer. */
        const val ASKS_READ = 3
        val DELAYS_S = listOf(1L, 2L, 4L, 8L)
    }
}

/** The waits on you, the longest first, as the widget lists them. */
private fun waits(mac: AgentWidgetMac?): List<AgentWidgetRow> =
    agentWidgetItems(listOfNotNull(mac)).map { it.row.copy(ask = null) }
        .filter { it.state == AgentState.NeedsYou }

/** What the Mac read off [terminal] in the wait that began at [since]. */
private fun AgentDialogState.widgetRead(terminal: String?, key: String, since: Long?) =
    terminal?.let { read(it, key) }?.takeIf { it.ts >= (since ?: 0) }

/** What the agent on [terminal] asks, once the Mac has read it and while it's unanswered. */
internal fun AgentDialogState.widgetAsk(
    terminal: String?,
    key: String,
    since: Long?
): AgentWidgetAsk? =
    widgetRead(terminal, key, since)?.takeUnless(::isAnswered)?.let(AgentWidgetAsk::of)
