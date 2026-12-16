package cx.lpm.mobile.feature.widgets

import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.lock.AppLock
import cx.lpm.mobile.core.data.mac.LastAnswers
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.data.widget.AgentWidgetSurface
import cx.lpm.mobile.core.data.widget.liveMac
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.push.watch.WatchFeed
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNot
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Keeps the Agents widget in step with the live Mac (iOS `AgentWidgetPublisher`):
 * writes its rows once they've settled for a second, so a burst of status changes
 * is one write, and drops the rows and kept answers of Macs the phone no longer has. Leaving the app
 * stamps them as seen then, the last the phone hears of the Mac until it's back, and
 * leaves them with the watch.
 */
@Singleton
class AgentWidgetPublisher @Inject constructor(
    private val session: MacSession,
    private val store: AgentWidgetStore,
    private val answers: LastAnswers,
    private val asks: AgentWidgetAskReader,
    private val lock: AppLock,
    private val surface: AgentWidgetSurface,
    private val watch: WatchFeed,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    private val live = MutableStateFlow<AgentWidgetMac?>(null)

    fun start() {
        scope.launch {
            combine(
                session.state,
                session.link.state,
                session.store<ProjectsStore>().state,
                session.store<TerminalsStore>().state,
                session.store<AgentDialogStore>().state,
                ::liveMac
            ).distinctUntilChanged().collectLatest { mac ->
                live.value = mac
                mac ?: return@collectLatest
                delay(SETTLE_MS)
                withContext(Dispatchers.IO) { store.publish(mac) }
            }
        }
        ProcessLifecycleOwner.get().lifecycle.addObserver(
            object : DefaultLifecycleObserver {
                override fun onStop(owner: LifecycleOwner) {
                    val mac = live.value
                    scope.launch(Dispatchers.IO) {
                        mac?.let(store::confirm)
                        watch.sync()
                    }
                }
            }
        )
        scope.launch { asks.follow(live) }
        // The lock decides whether an answer pressed on the widget opens the app first.
        scope.launch {
            lock.state.map { it.enabled }.distinctUntilChanged().drop(1)
                .collect { surface.refresh() }
        }
        scope.launch {
            session.state
                .filterNot { it.demoMode }
                .map { state -> state.macs.map { it.widgetId }.toSet() }
                .distinctUntilChanged()
                .collect { kept ->
                    withContext(Dispatchers.IO) {
                        val gone = store.macs.value.map { it.id }.toSet() - kept
                        if (gone.isNotEmpty()) store.remove(gone)
                        answers.keep(kept)
                    }
                }
        }
    }

    private companion object {
        const val SETTLE_MS = 1_000L
    }
}
