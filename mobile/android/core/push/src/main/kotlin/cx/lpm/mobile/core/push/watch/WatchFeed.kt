package cx.lpm.mobile.core.push.watch

import android.content.Context
import androidx.core.app.NotificationManagerCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.push.DemoAlerts
import cx.lpm.mobile.core.push.AlertExtras
import cx.lpm.mobile.core.push.toAlert
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchWire
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * The list lpm Link on the watch shows, read off this phone's notifications, and left in
 * the Data Layer for the watch's tile and complication and for when it next opens (iOS
 * `WatchLink.sync`): whenever an alert is posted, answered or withdrawn, when the app goes
 * to the background, and when Demo Mode starts or ends. Nothing is left without a watch
 * that has lpm Link.
 */
@Singleton
class WatchFeed @Inject constructor(
    @param:ApplicationContext private val context: Context,
    @param:ApplicationScope private val scope: CoroutineScope,
    private val demo: DemoAlerts
) {
    private val manager = NotificationManagerCompat.from(context)
    private val wanted = Channel<Unit>(Channel.CONFLATED)

    init {
        scope.launch { for (ask in wanted) listed() }
    }

    fun start() {
        scope.launch { demo.switched.collect { sync() } }
        ProcessLifecycleOwner.get().lifecycle.addObserver(
            object : DefaultLifecycleObserver {
                override fun onStop(owner: LifecycleOwner) = sync()
            }
        )
    }

    /** Leaves the current list with the watch soon; requests made meanwhile are one. */
    fun sync() {
        wanted.trySend(Unit)
    }

    /** The list, also left with the watch for when it next opens out of the phone's reach. */
    internal suspend fun listed(): List<WatchItem> {
        val items = WatchItems.items(shown())
        leave(WatchGlance(items, System.currentTimeMillis()))
        return items
    }

    /**
     * The alerts still showing that a button answers, with every one of their buttons,
     * and in Demo Mode the demo Mac's.
     */
    internal fun shown(): List<WatchItems.Shown> = posted() + demo.current().map { alert ->
        WatchItems.Shown(DEMO + alert.statusKey, alert, alert.ts ?: 0L, context.watchButtons(alert))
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
        val services = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context)
        if (services != ConnectionResult.SUCCESS) return
        try {
            val watches = Wearable.getCapabilityClient(context)
                .getCapability(WatchWire.WATCH_CAPABILITY, CapabilityClient.FILTER_ALL)
                .await()
            if (watches.nodes.isEmpty()) return
            val item = PutDataRequest.create(WatchWire.GLANCE_PATH)
                .setData(WatchWire.encode(glance))
                .setUrgent()
            Wearable.getDataClient(context).putDataItem(item).await()
        } catch (e: ApiException) {
            // No Wear OS on this phone, or the watch went away: it reads the list when it asks.
        }
    }

    internal companion object {
        private const val DEMO = "demo:"

        /** An alert from the demo Mac, which has no notification to leave word on. */
        fun isDemo(id: String): Boolean = id.startsWith(DEMO)
    }
}
