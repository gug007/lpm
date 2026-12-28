package cx.lpm.mobile.core.watch

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** What a notification waits on, which the watch's badge says. */
@Serializable
enum class WatchKind {
    /** A permission prompt: Allow or Deny. */
    @SerialName("permission")
    Permission,

    /** A question an agent or an automation asks. */
    @SerialName("question")
    Question,

    /** A finished turn, which takes a reply. */
    @SerialName("finished")
    Finished;

    /** The agent or automation can't go on without an answer. */
    val blocks: Boolean get() = this != Finished
}

/**
 * Something on the phone that needs you (iOS `WatchItem`): an agent waiting on a prompt or
 * a question, a finished turn that takes a reply, an automation's question. Each is a
 * notification a button answers, or an agent still waiting without one.
 */
@Serializable
data class WatchItem(
    /** The notification's tag on the phone, or the waiting agent's. */
    val id: String,
    val kind: WatchKind,
    /** The project, as the Mac's sidebar names it. */
    val title: String,
    /** Who asks: the agent's tab ("Claude") or the automation. */
    val from: String,
    /** The question, or the words a finished turn ended on. */
    val headline: String,
    /** The lines about it: a prompt's command, a finished turn's changes. */
    val details: List<String> = emptyList(),
    /** Which of [details] is a command, shown as code. */
    val code: Int? = null,
    /** When the notification was posted or the wait began, in epoch milliseconds. */
    val date: Long,
    /** None when only the phone can answer it. */
    val buttons: List<WatchButton>,
    /** For an agent without a notification, when the phone last knew it was waiting. */
    val asOf: Long? = null,
    /** The demo Mac's, so a press acts on nothing real. */
    val demo: Boolean = false,
    /** The question its buttons answer; null for a finished turn, or from an older phone. */
    val asked: WatchQuestion? = null
) {
    /**
     * A permission prompt's two buttons that send at once: Deny and Allow, which come
     * before any other ("Don't ask again") in the prompt's own order.
     */
    val pair: Pair<WatchButton, WatchButton>?
        get() {
            if (kind != WatchKind.Permission) return null
            val plain = buttons.filterNot { it.written }
            if (plain.size < 2) return null
            val deny = plain.firstOrNull { it.destructive } ?: return null
            val allow = plain.firstOrNull { !it.destructive } ?: return null
            return deny to allow
        }
}

/** One of a notification's buttons, as the phone offers it. */
@Serializable
data class WatchButton(
    /** The button's identifier, sent back as is. */
    val id: String,
    val title: String,
    /** Takes words: "Reply", "Tell Claude…", "Type something…". */
    val written: Boolean = false,
    val destructive: Boolean = false,
    val placeholder: String = "",
    /** Words to answer with in one tap, beside the words field. */
    val suggestions: List<String> = emptyList()
)
