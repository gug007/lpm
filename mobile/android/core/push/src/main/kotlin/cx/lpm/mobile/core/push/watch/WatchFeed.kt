package cx.lpm.mobile.core.push.watch

import android.content.Context
import androidx.core.app.NotificationManagerCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.mac.MacStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.DemoAlerts
import cx.lpm.mobile.core.data.push.LiveSnapshot
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.data.widget.liveMac
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.push.AlertExtras
import cx.lpm.mobile.core.push.LiveNotification
import cx.lpm.mobile.core.push.appOnScreen
import cx.lpm.mobile.core.push.toAlert
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchWire
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/**
 * The list lpm Link on the watch shows, read off this phone's notifications and what it
 * knows of every Mac's agents ([WatchAgents]), and left in the Data Layer for the watch's
 * tile and complication and for when it next opens (iOS `WatchLink.sync`): whenever an alert is posted, answered or withdrawn, when the app goes
 * to the background, and when Demo Mode starts or ends. Nothing is left without a watch
 * that has lpm Link.
 */
@Singleton
class WatchFeed @Inject constructor(
    @param:ApplicationContext private val context: Context,
    @param:ApplicationScope private val scope: CoroutineScope,
    private val demo: DemoAlerts,
    private val session: MacSession,
    private val widget: AgentWidgetStore,
    private val macStore: MacStore,
    private val prefs: AppPreferences
) {
    private val manager = NotificationManagerCompat.from(context)
    private val wanted = Channel<Unit>(Channel.CONFLATED)

    /** When each agent's answer from the watch went, until its Mac says it went on. */
    private val answered = ConcurrentHashMap<WatchAgents.AgentId, Long>()

    init {
        scope.launch { for (ask in wanted) listed() }
    }

    fun start() {
        scope.launch { demo.switched.collect { sync() } }
    }

    /** Leaves the current list with the watch soon; requests made meanwhile are one. */
    fun sync() {
        wanted.trySend(Unit)
    }

    /**
     * The list and the agents at work, also left with the watch for when it next opens out
     * of the phone's reach.
     */
    internal suspend fun listed(): WatchGlance {
        val agents = agents()
        val glance = WatchGlance(
            context.watchItems(shown(), agents),
            System.currentTimeMillis(),
            agents.working,
            noMac()
        )
        leave(glance)
        return glance
    }

    /** The watch's request may have started the process, so the saved Macs load first. */
    private suspend fun noMac(): Boolean {
        if (session.state.value.demoMode) return false
        if (!prefs.isLoaded) prefs.load()
        return macStore.loadRecords().isEmpty()
    }

    /** Every Mac's agents as this phone knows them now. */
    internal fun agents(): WatchAgents {
        val demoMode = session.state.value.demoMode
        return WatchAgents(
            // Demo Mode's rows can outlast it by a moment.
            macs = widget.macs.value.filter { demoMode || it.id != DemoServer.SERVER_ID },
            live = live(),
            pushed = pushed(),
            answered = answered,
            now = System.currentTimeMillis()
        )
    }

    internal fun answered(agent: AgentAnswer) {
        val macId = agent.serverId ?: return
        val now = System.currentTimeMillis()
        answered.values.removeAll { now - it >= 60_000 }
        answered[WatchAgents.AgentId(macId, agent.project, agent.key)] = now
    }

    /**
     * The Mac on screen, off its own link. Only the open app's counts: in the background
     * Android may have cut it without a word.
     */
    private fun live(): AgentWidgetMac? {
        val state = session.state.value
        val onScreen = appOnScreen() && session.client?.isVerifying != true
        if (!state.demoMode && !onScreen) return null
        return liveMac(
            state,
            session.link.state.value,
            session.store<ProjectsStore>().state.value,
            session.store<TerminalsStore>().state.value,
            session.store<AgentDialogStore>().state.value
        )
    }

    /** The last update each Mac pushed to its live card, while the card shows. */
    private fun pushed(): Map<String, LiveSnapshot> = manager.activeNotifications
        .filter { it.id == LiveNotification.ID }
        .mapNotNull { sbn ->
            val macId = sbn.tag ?: return@mapNotNull null
            val pushed = sbn.notification.extras.getString(LiveNotification.PUSHED)
                ?: return@mapNotNull null
            val payload = try {
                Json.parseToJsonElement(pushed) as? JsonObject
            } catch (e: SerializationException) {
                null
            }
            payload?.let { macId to LiveSnapshot.parse(it) }
        }
        .toMap()

    /** Whether a watch with lpm Link is paired, in reach or not. */
    suspend fun hasWatch(): Boolean {
        val services = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context)
        if (services != ConnectionResult.SUCCESS) return false
        return try {
            Wearable.getCapabilityClient(context)
                .getCapability(WatchWire.WATCH_CAPABILITY, CapabilityClient.FILTER_ALL)
                .await()
                .nodes
                .isNotEmpty()
        } catch (e: ApiException) {
            // No Wear OS on this phone.
            false
        }
    }

    /**
     * The alerts still showing that a button answers, with every one of their buttons,
     * and in Demo Mode the demo Mac's.
     */
    internal fun shown(): List<WatchItems.Shown> = posted() + demo.current().map { alert ->
        WatchItems.Shown(
            DEMO + alert.statusKey,
            alert,
            alert.ts ?: 0L,
            context.watchButtons(alert),
            demo = true
        )
    }

    private fun posted(): List<WatchItems.Shown> = manager.activeNotifications.mapNotNull { sbn ->
        val tag = sbn.tag ?: return@mapNotNull null
        // A notice that an answer wasn't sent has no buttons left to press.
        if (sbn.id != AlertExtras.NOTIFICATION_ID || sbn.notification.actions.isNullOrEmpty()) {
            return@mapNotNull null
        }
        val alert = sbn.notification.extras.toAlert() ?: return@mapNotNull null
        WatchItems.Shown(tag, alert, sbn.postTime, context.watchButtons(alert))
    }

    private suspend fun leave(glance: WatchGlance) {
        if (!hasWatch()) return
        try {
            val item = PutDataRequest.create(WatchWire.GLANCE_PATH)
                .setData(WatchWire.encode(glance))
                .setUrgent()
            Wearable.getDataClient(context).putDataItem(item).await()
        } catch (e: ApiException) {
            // The watch went away: it reads the list when it asks.
        }
    }

    internal companion object {
        private const val DEMO = "demo:"

        /** An alert from the demo Mac, which has no notification to leave word on. */
        fun isDemo(id: String): Boolean = id.startsWith(DEMO)
    }
}
