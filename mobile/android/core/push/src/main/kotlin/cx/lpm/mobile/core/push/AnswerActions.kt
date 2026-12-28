package cx.lpm.mobile.core.push

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.annotation.StringRes
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput
import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.JobAnswer
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk

/**
 * The buttons an alert offers (PROTOCOL.md "Answering from a notification"): Allow
 * and Deny, after "Tell Claude…" when the prompt's no takes words and before "Don't
 * ask again" when it has that, a question's choices and its text box, or Reply with a
 * text field. Each one asks for the phone to be unlocked and sends the alert itself
 * along to [AnswerReceiver]. A notification shows three buttons at most, so "Don't ask
 * again" shows only beside Allow and Deny alone, and a question with more keeps its
 * text box and as many of its first choices as fit. With [brief], "Don't ask again"
 * keeps that short name rather than the Mac's words, for buttons sharing a narrow row.
 */
internal fun Context.answerActions(
    alert: PushAlert,
    tag: String,
    brief: Boolean = false
): List<NotificationCompat.Action> =
    fitted(buttonsOf(alert, brief)).map { answerAction(alert, tag, it) }

/** One answer button; a written one offers `choices` to answer with in a tap. */
internal fun Context.answerAction(
    alert: PushAlert,
    tag: String,
    button: AnswerButton,
    choices: List<String> = emptyList()
): NotificationCompat.Action {
    val (action, option, title) = button
    val intent = Intent(this, AnswerReceiver::class.java)
        .setAction(AnswerRequest.ACTION)
        .putExtras(alert.extras())
        .putExtra(AnswerRequest.TAG, tag)
        .putExtra(AnswerRequest.ANSWER, action.wire)
        .putExtra(AnswerRequest.OPTION, option)
    val written = action.written
    // Written words are filled in by the system, so only those intents are mutable.
    val mutability = if (written) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE
    val pending = PendingIntent.getBroadcast(
        this,
        "$tag|${action.wire}|${option.orEmpty()}|${alert.question}".hashCode(),
        intent,
        mutability or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val builder = NotificationCompat.Action.Builder(null, title, pending)
        .setAuthenticationRequired(true)
    if (written) {
        val input = RemoteInput.Builder(AnswerRequest.REPLY_TEXT)
            .setLabel(getString(answerHint(alert, action)))
        if (choices.isNotEmpty()) input.setChoices(choices.toTypedArray())
        builder
            .addRemoteInput(input.build())
            .setAllowGeneratedReplies(false)
        if (action == AgentAnswerAction.Reply) {
            builder.setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
        }
    }
    return builder.build()
}

/**
 * The question the alert's buttons answer. Each question has intents of its own, or the
 * buttons still showing for an older one would answer the newest under the same tag.
 */
internal val PushAlert.question: String
    get() = "${questionId.orEmpty()}|$ts"

/** What a written button's field says before anything is in it. */
@StringRes
internal fun answerHint(alert: PushAlert, action: AgentAnswerAction): Int = when {
    action == AgentAnswerAction.Reply -> R.string.answer_reply_hint
    alert.choices == null -> R.string.answer_instead_hint
    else -> R.string.answer_input_hint
}

internal const val MAX_BUTTONS = 3

private fun fitted(buttons: List<AnswerButton>): List<AnswerButton> {
    if (buttons.size <= MAX_BUTTONS) return buttons
    val kept = buttons.filterNot { it.action == AgentAnswerAction.Always }
    if (kept.size <= MAX_BUTTONS) return kept
    val (written, picks) = kept.partition { it.action.written }
    return picks.take(MAX_BUTTONS - written.size) + written
}

internal data class AnswerButton(
    val action: AgentAnswerAction,
    val option: String?,
    val title: String
)

internal val AgentAnswerAction.written: Boolean
    get() = this == AgentAnswerAction.Reply || this == AgentAnswerAction.Input

/** Each button in order: one per choice for a pick, the text box after them. */
internal fun Context.buttonsOf(alert: PushAlert, brief: Boolean = false): List<AnswerButton> =
    alert.actions.flatMap { action ->
        when (action) {
            AgentAnswerAction.Allow ->
                listOf(AnswerButton(action, null, getString(R.string.answer_allow)))

            AgentAnswerAction.Deny ->
                listOf(AnswerButton(action, null, getString(R.string.answer_deny)))

            AgentAnswerAction.Reply ->
                listOf(AnswerButton(action, null, getString(R.string.answer_reply)))

            AgentAnswerAction.Pick ->
                alert.choices?.choices.orEmpty().map { AnswerButton(action, it.key, it.label) }

            AgentAnswerAction.Always -> listOfNotNull(
                alert.dialog?.always?.let {
                    AnswerButton(
                        action,
                        it.key,
                        if (brief) getString(R.string.answer_always) else it.label
                    )
                }
            )

            AgentAnswerAction.Input -> listOfNotNull(
                alert.choices?.let { choices ->
                    choices.inputKey?.let { AnswerButton(action, it, choices.inputTitle) }
                } ?: alert.dialog?.let { dialog ->
                    dialog.inputKey?.let { AnswerButton(action, it, dialog.inputTitle) }
                }
            )
        }
    }

/** A tapped answer button: the alert it belongs to, its notification and what was chosen. */
internal data class AnswerRequest(
    val alert: PushAlert,
    val tag: String,
    val action: AgentAnswerAction?,
    val text: String?,
    /** The choice or text box a question's button answers. */
    val option: String? = null,
    /** The button pressed on an automation's question. */
    val press: PushAsk.Press? = null
) {
    /** Null for written words with nothing in them, or a button the alert doesn't offer. */
    val answer: AgentAnswer?
        get() {
            val action = action ?: return null
            if (action.written && text.isNullOrEmpty()) return null
            return alert.answer(action, text, option)
        }

    /** What a press on an automation's question answers; null when it answers nothing. */
    val jobAnswer: JobAnswer?
        get() {
            val ask = alert.ask ?: return null
            return JobAnswer(
                serverId = alert.serverId,
                project = alert.project,
                jobId = alert.automationId ?: return null,
                askId = ask.id,
                answers = ask.answers(press ?: return null, text) ?: return null,
                written = press == PushAsk.Press.Words
            )
        }

    companion object {
        const val ACTION = "cx.lpm.mobile.action.ANSWER_AGENT"
        const val TAG = "answerTag"
        const val ANSWER = "answer"
        const val OPTION = "answerOption"
        const val ASK_PRESS = "askPress"
        const val REPLY_TEXT = "replyText"

        fun from(intent: Intent): AnswerRequest? {
            if (intent.action != ACTION) return null
            val extras = intent.extras ?: return null
            val alert = extras.toAlert() ?: return null
            val action = AgentAnswerAction.of(extras.getString(ANSWER))
            val press = PushAsk.Press.of(extras.getString(ASK_PRESS))
            if (action == null && press == null) return null
            return AnswerRequest(
                alert = alert,
                tag = extras.getString(TAG) ?: return null,
                action = action,
                text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(REPLY_TEXT)
                    ?.toString()?.trim(),
                option = extras.getString(OPTION),
                press = press
            )
        }
    }
}
