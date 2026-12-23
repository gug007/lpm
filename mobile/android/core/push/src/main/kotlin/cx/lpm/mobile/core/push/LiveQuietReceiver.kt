package cx.lpm.mobile.core.push

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import cx.lpm.mobile.core.data.session.MacSession
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

/** An agents-at-work card has had nothing newer in its time ([LiveNotifier.wentQuiet]). */
@AndroidEntryPoint
class LiveQuietReceiver : BroadcastReceiver() {
    @Inject
    lateinit var live: LiveNotifier

    @Inject
    lateinit var publisher: LivePublisher

    @Inject
    lateinit var session: MacSession

    override fun onReceive(context: Context, intent: Intent) {
        val macId = intent.getStringExtra(LiveNotification.MAC_ID) ?: return
        // On the live link, no news is that nothing changed.
        if (appOnScreen() && session.showsLive(macId)) publisher.again() else live.wentQuiet(macId)
    }

    companion object {
        fun intent(context: Context, macId: String): PendingIntent = PendingIntent.getBroadcast(
            context,
            "quiet|$macId".hashCode(),
            Intent(context, LiveQuietReceiver::class.java)
                .putExtra(LiveNotification.MAC_ID, macId),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
    }
}
