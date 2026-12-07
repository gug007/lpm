package cx.lpm.mobile.core.push

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.net.toUri
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.RemindLater
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

/** Where a reminder's alarm and a notification's "Remind me" buttons land. */
@AndroidEntryPoint
class ReminderReceiver : BroadcastReceiver() {
    @Inject
    lateinit var reminders: DefaultAgentReminders

    override fun onReceive(context: Context, intent: Intent) {
        val extras = intent.extras ?: return
        val alert = extras.toAlert() ?: return
        val tag = extras.getString(TAG) ?: return
        when (intent.action) {
            FIRE -> reminders.fire(extras.getString(ID) ?: return, alert, tag)

            SNOOZE -> reminders.snooze(
                alert,
                tag,
                RemindLater.of(extras.getString(CHOICE)) ?: return
            )
        }
    }

    companion object {
        const val FIRE = "cx.lpm.mobile.action.REMINDER_FIRE"
        const val SNOOZE = "cx.lpm.mobile.action.REMINDER_SNOOZE"
        const val TAG = "reminderTag"
        const val ID = "reminderId"
        const val CHOICE = "reminderChoice"
    }
}

/**
 * The "Remind me" buttons on an agent's waiting notification, in the [room] the
 * notification has left after its answers: Android shows three buttons at most.
 */
internal fun Context.remindActions(alert: PushAlert, tag: String): List<NotificationCompat.Action> =
    RemindLater.entries.map { choice ->
        val intent = Intent(this, ReminderReceiver::class.java)
            .setAction(ReminderReceiver.SNOOZE)
            .setData(("lpm-snooze:" + Uri.encode("$tag|${choice.wire}")).toUri())
            .putExtras(alert.extras())
            .putExtra(ReminderReceiver.TAG, tag)
            .putExtra(ReminderReceiver.CHOICE, choice.wire)
        val pending = PendingIntent.getBroadcast(
            this,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        NotificationCompat.Action.Builder(null, getString(choice.title), pending).build()
    }

private val RemindLater.title: Int
    get() = when (this) {
        RemindLater.Hour -> R.string.remind_hour
        RemindLater.Tonight -> R.string.remind_tonight
    }
