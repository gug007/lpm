package cx.lpm.mobile.core.push

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.format.DateFormat
import android.text.style.StyleSpan
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import java.util.Date

/**
 * The look of a [LiveCard], the Agents widget as a notification: one ongoing
 * notification per Mac, quiet, asking Android 16 to promote it to a Live Update. The
 * title is the Mac; expanded, each agent is its project on a line of its own (once
 * for consecutive tabs of one project), then the tab in bold and its time. Collapsed
 * and in the status bar chip it is the most urgent tab and its time, while the header
 * counts up from that agent's start. The accent carries the state — orange when one
 * needs you, the working blue, the done blue at the end — since a Live Update can't
 * color its text. A wait offers Open, after the lead's Allow and Deny when it waits on
 * a permission prompt, while there's room: a notification shows three buttons at most,
 * so "Don't ask again" takes Open's place, and a tap on the card opens the tab too.
 * The final card can be swiped away and goes by itself after 15 minutes. One whose Mac
 * has gone quiet greys, says when it was last heard from and loses its buttons.
 */
internal object LiveNotification {
    const val CHANNEL = "agents-live"

    /** Live cards share one id; the Mac's id is the tag. */
    const val ID = 2

    const val ENDED = "liveEnded"
    const val MAC_ID = "liveMacId"

    /** The Mac's own update, as it sent it, which the watch's list is read from. */
    const val PUSHED = "livePushed"

    /** Millis the Mac was heard from, and past which the card is out of date. */
    const val HEARD_AT = "liveHeardAt"
    const val STALE_AT = "liveStaleAt"

    private const val LINGER_MS = 15 * 60 * 1000L
    private const val SEPARATOR = " · "

    fun build(
        context: Context,
        card: LiveCard,
        pushed: String? = null,
        heardAt: Long = 0,
        staleAt: Long = 0
    ): Notification {
        val open = context.openIntent("live|${card.macId}".hashCode(), card.openExtras())
        val atWork = context.getString(R.string.live_at_work)
        val lead = card.lead
        val builder = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_lpm)
            .setColor(ContextCompat.getColor(context, card.tone.color))
            .setContentTitle(card.macName ?: atWork)
            .setContentText(lead?.let { context.line(it) } ?: atWork)
            .setContentIntent(open)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOnlyAlertOnce(true)
            .setLocalOnly(true)
            .addExtras(
                Bundle().apply {
                    putBoolean(ENDED, card.ended)
                    putString(PUSHED, pushed)
                    putLong(HEARD_AT, heardAt)
                    putLong(STALE_AT, staleAt)
                }
            )
        if (card.entries.isNotEmpty()) {
            builder.setStyle(
                NotificationCompat.BigTextStyle().bigText(
                    context.list(card.entries, card.ask?.subject)
                )
            )
        }
        val counting = card.countingFrom
        val at = counting ?: card.at
        if (at != null) builder.setWhen(at).setShowWhen(true) else builder.setShowWhen(false)
        if (counting != null) builder.setUsesChronometer(true)
        if (card.ended) {
            return builder.setAutoCancel(true).setTimeoutAfter(LINGER_MS).build()
        }
        builder
            .setOngoing(true)
            .setRequestPromotedOngoing(true)
            .setDeleteIntent(dismissIntent(context, card.macId))
        lead?.let { builder.setShortCriticalText(listOfNotNull(it.tab, it.time).joinToString(" ")) }
        val answers = card.ask?.let { ask ->
            context.answerActions(ask.alert, "live-answer|${card.macId}", brief = true)
        }.orEmpty()
        answers.forEach(builder::addAction)
        if (card.tone == LiveCard.Tone.NeedsYou && answers.size < MAX_BUTTONS) {
            builder.addAction(0, context.getString(R.string.live_open), open)
        }
        return builder.build()
    }

    /** A card whose Mac has gone quiet: what it last said, with no clock running on. */
    fun outOfDate(context: Context, shown: Notification): Notification {
        val heard = Date(shown.extras.getLong(HEARD_AT))
        val time = DateFormat.getTimeFormat(context).format(heard)
        // Taken off the copy itself: a builder with no actions keeps those it recovered.
        val quiet = shown.clone().apply { actions = null }
        return Notification.Builder.recoverBuilder(context, quiet)
            .setColor(ContextCompat.getColor(context, R.color.push_unknown))
            .setSubText(context.getString(R.string.live_last_heard, time))
            .setUsesChronometer(false)
            .setShowWhen(false)
            .build()
    }

    /** "Rate limiting · 40s", "Claude 2 · problem · 2m". */
    private fun Context.line(entry: LiveCard.Entry): String =
        listOfNotNull(entry.tab, detail(entry)).joinToString(SEPARATOR)

    private fun Context.detail(entry: LiveCard.Entry): String? {
        val problem = if (entry.problem) getString(R.string.live_problem) else null
        return listOfNotNull(problem, entry.time).joinToString(SEPARATOR).ifEmpty { null }
    }

    // The lead's question goes right under it, over its Allow and Deny.
    private fun Context.list(entries: List<LiveCard.Entry>, asked: String?): CharSequence =
        SpannableStringBuilder().apply {
            entries.forEachIndexed { index, entry ->
                if (isNotEmpty()) append('\n')
                entry.project?.let { append(it).append('\n') }
                append(entry.tab, StyleSpan(Typeface.BOLD), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                detail(entry)?.let { append(SEPARATOR).append(it) }
                if (index == 0 && !asked.isNullOrEmpty()) append('\n').append(asked)
            }
        }

    private val LiveCard.Tone.color: Int
        get() = when (this) {
            LiveCard.Tone.NeedsYou -> R.color.push_needs_you
            LiveCard.Tone.Working -> R.color.push_working
            LiveCard.Tone.Done -> R.color.push_done
        }

    /** Android asks that a swiped-away Live Update isn't posted again. */
    private fun dismissIntent(context: Context, macId: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            "dismiss|$macId".hashCode(),
            Intent(context, LiveDismissedReceiver::class.java).putExtra(MAC_ID, macId),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

    private fun LiveCard.openExtras(): Bundle = Bundle().apply {
        val target = open ?: return@apply
        putString(NotificationOpenTarget.PROJECT, target.project)
        putString(NotificationOpenTarget.SERVER_ID, macId)
        if (target.terminalId != null) {
            putString(NotificationOpenTarget.TARGET, "terminal")
            putString(NotificationOpenTarget.TERMINAL_ID, target.terminalId)
        }
    }
}
