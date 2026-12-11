package cx.lpm.mobile.feature.speech.catchup

import android.content.Context
import androidx.annotation.StringRes
import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.push.AnswerOutcome
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.feature.speech.R
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject

/** What Catch up says in the voice, and on the lock screen. */
class CatchUpWords @Inject constructor(@param:ApplicationContext private val context: Context) {
    val replyHow: String get() = text(R.string.catch_up_say_how)
    val openToReply: String get() = text(R.string.catch_up_say_open)
    val openToReplyTitle: String get() = text(R.string.catch_up_open_title)
    val canceled: String get() = text(R.string.catch_up_say_canceled)
    val sent: String get() = text(R.string.catch_up_say_sent)
    val allDone: String get() = text(R.string.catch_up_say_done)
    val noSpeech: String get() = text(UiR.string.ui_dictation_no_speech)
    val noVoice: String get() = text(R.string.speech_error_synthesis)

    /** Whose reply it is, and how its turn ended when that's a problem or all there is to say. */
    fun opening(item: CatchUpItem): String {
        val words = when {
            item.hadProblem -> R.string.catch_up_say_problem
            item.sentences.isEmpty() -> R.string.catch_up_say_finished
            else -> R.string.catch_up_say_whose
        }
        return text(words, item.title, item.reply.project)
    }

    /** "Catch up · 2 of 5", under the tab's title on the lock screen. */
    fun place(index: Int, count: Int): String = text(R.string.catch_up_lock_place, index + 1, count)

    fun replyingTo(title: String): String = text(R.string.catch_up_replying_to, title)

    fun heard(draft: String): String = text(R.string.catch_up_say_heard, draft)

    fun notSent(reason: String): String = text(R.string.catch_up_not_sent, reason)

    fun notSentSpoken(reason: String): String = text(R.string.catch_up_say_not_sent, reason)

    fun failure(failure: DictationFailure): String = when (failure) {
        DictationFailure.NoSpeech -> noSpeech
        DictationFailure.Denied -> text(UiR.string.ui_dictation_denied)
        DictationFailure.Unavailable -> text(UiR.string.ui_dictation_unavailable)
        is DictationFailure.Computer -> failure.message
    }

    /** Why a reply didn't go; null once it did. */
    fun reason(outcome: AnswerOutcome): String? = when (outcome) {
        AnswerOutcome.Sent -> null

        is AnswerOutcome.Refused -> outcome.error

        is AnswerOutcome.Unreachable ->
            outcome.macName
                ?.let { text(R.string.catch_up_unreachable, it) }
                ?: text(R.string.catch_up_unreachable_mac)

        AnswerOutcome.UnknownMac -> text(R.string.catch_up_unknown_mac)
    }

    private fun text(@StringRes id: Int, vararg args: Any): String = context.getString(id, *args)
}
