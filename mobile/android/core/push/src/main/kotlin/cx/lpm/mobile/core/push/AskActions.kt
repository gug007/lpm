package cx.lpm.mobile.core.push

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk

/**
 * The buttons that answer an automation's question (iOS `AgentAlertAsk`): yes and
 * no, each option and "Something else…", or "Write an answer…". Three at most, so
 * a longer list keeps its first options and "Something else…". Each asks for the
 * phone to be unlocked and sends the alert along to [AnswerReceiver].
 */
internal fun Context.askActions(alert: PushAlert, tag: String): List<NotificationCompat.Action> {
    val ask = alert.ask ?: return emptyList()
    val presses = ask.presses
    val fitted = if (ask.fitsButtons) {
        presses
    } else {
        val words = presses.filter { it == PushAsk.Press.Words }
        presses.filterNot { it == PushAsk.Press.Words }.take(MAX_ASK_BUTTONS - words.size) + words
    }
    return fitted.map { askAction(alert, tag, ask, it) }
}

/** One of an automation question's buttons. */
internal fun Context.askAction(
    alert: PushAlert,
    tag: String,
    ask: PushAsk,
    press: PushAsk.Press
): NotificationCompat.Action {
    val intent = Intent(this, AnswerReceiver::class.java)
        .setAction(AnswerRequest.ACTION)
        .putExtras(alert.extras())
        .putExtra(AnswerRequest.TAG, tag)
        .putExtra(AnswerRequest.ASK_PRESS, press.wire)
    val written = press == PushAsk.Press.Words
    val mutability = if (written) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE
    val pending = PendingIntent.getBroadcast(
        this,
        "$tag|ask|${press.wire}|${alert.question}".hashCode(),
        intent,
        mutability or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val builder = NotificationCompat.Action.Builder(null, askTitle(ask, press), pending)
        .setAuthenticationRequired(true)
    if (written) {
        builder
            .addRemoteInput(
                RemoteInput.Builder(AnswerRequest.REPLY_TEXT)
                    .setLabel(getString(R.string.answer_input_hint))
                    .build()
            )
            .setAllowGeneratedReplies(false)
    }
    return builder.build()
}

/** Whether every answer has a button of its own. */
internal val PushAsk.fitsButtons: Boolean get() = presses.size <= MAX_ASK_BUTTONS

private const val MAX_ASK_BUTTONS = 3

internal fun Context.askTitle(ask: PushAsk, press: PushAsk.Press): String = when (press) {
    PushAsk.Press.Yes -> ask.yes

    PushAsk.Press.No -> ask.no

    is PushAsk.Press.Pick -> ask.options.getOrElse(press.index) { "" }

    PushAsk.Press.Words -> getString(
        if (ask.kind ==
            PushAsk.Kind.Choice
        ) {
            R.string.ask_something_else
        } else {
            R.string.ask_write_answer
        }
    )
}

private object AskExtras {
    const val ID = "alert.ask.id"
    const val QUESTION = "alert.ask.question"
    const val KIND = "alert.ask.kind"
    const val TEXT = "alert.ask.text"
    const val YES = "alert.ask.yes"
    const val NO = "alert.ask.no"
    const val OPTIONS = "alert.ask.options"
    const val OTHER = "alert.ask.other"
}

internal fun Bundle.putAsk(ask: PushAsk) {
    putString(AskExtras.ID, ask.id)
    putString(AskExtras.QUESTION, ask.question)
    putString(AskExtras.KIND, ask.kind.wire)
    putString(AskExtras.TEXT, ask.text)
    putString(AskExtras.YES, ask.yes)
    putString(AskExtras.NO, ask.no)
    putStringArrayList(AskExtras.OPTIONS, ArrayList(ask.options))
    putBoolean(AskExtras.OTHER, ask.other)
}

internal fun Bundle.ask(): PushAsk? {
    val id = getString(AskExtras.ID)?.takeIf { it.isNotEmpty() } ?: return null
    return PushAsk(
        id = id,
        question = getString(AskExtras.QUESTION) ?: return null,
        kind =
            PushAsk.Kind.entries.firstOrNull {
                it.wire == getString(AskExtras.KIND)
            } ?: return null,
        text = getString(AskExtras.TEXT).orEmpty(),
        yes = getString(AskExtras.YES) ?: "Yes",
        no = getString(AskExtras.NO) ?: "No",
        options = getStringArrayList(AskExtras.OPTIONS).orEmpty(),
        other = getBoolean(AskExtras.OTHER)
    )
}
