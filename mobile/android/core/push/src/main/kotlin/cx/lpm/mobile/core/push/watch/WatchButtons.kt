package cx.lpm.mobile.core.push.watch

import android.content.Context
import androidx.core.app.NotificationCompat
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk
import cx.lpm.mobile.core.push.R
import cx.lpm.mobile.core.push.answerAction
import cx.lpm.mobile.core.push.answerHint
import cx.lpm.mobile.core.push.askAction
import cx.lpm.mobile.core.push.askTitle
import cx.lpm.mobile.core.push.buttonsOf
import cx.lpm.mobile.core.push.written
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchSuggestions

/**
 * An alert's buttons as the watch shows them: every one in the notification's order, not
 * just the three the phone's notification has room for, the written ones with the words
 * a tap answers with (iOS `WatchItems.button`).
 */
internal fun Context.watchButtons(alert: PushAlert): List<WatchButton> {
    val answers = buttonsOf(alert).map { button ->
        val written = button.action.written
        WatchButton(
            id = WatchPress.Answer(button.action, button.option).id,
            title = button.title,
            written = written,
            destructive = button.action == AgentAnswerAction.Deny,
            placeholder = if (written) getString(answerHint(alert, button.action)) else "",
            suggestions = suggestions(alert, button.action)
        )
    }
    val asks = alert.ask?.let { ask ->
        ask.presses.map { press ->
            val written = press == PushAsk.Press.Words
            WatchButton(
                id = WatchPress.Ask(press).id,
                title = askTitle(ask, press),
                written = written,
                placeholder = if (written) getString(R.string.answer_input_hint) else ""
            )
        }
    }
    return answers + asks.orEmpty()
}

/** A finished turn's Reply, and what a permission prompt is told instead. */
private fun suggestions(alert: PushAlert, action: AgentAnswerAction): List<String> = when {
    action == AgentAnswerAction.Reply -> WatchSuggestions.reply
    action == AgentAnswerAction.Input && alert.dialog != null -> WatchSuggestions.instead
    else -> emptyList()
}

/**
 * The notification on a paired watch, bridged from the phone: every button the watch
 * app offers, a written one with its suggestions (iOS `ReplyNotificationController`).
 * Null when it answers nothing, which leaves the watch the phone's own buttons.
 */
internal fun Context.watchExtender(
    alert: PushAlert,
    tag: String
): NotificationCompat.WearableExtender? {
    val actions = buttonsOf(alert).map {
        answerAction(alert, tag, it, suggestions(alert, it.action))
    } + alert.ask?.let { ask -> ask.presses.map { askAction(alert, tag, ask, it) } }.orEmpty()
    if (actions.isEmpty()) return null
    return NotificationCompat.WearableExtender().addActions(actions)
}
