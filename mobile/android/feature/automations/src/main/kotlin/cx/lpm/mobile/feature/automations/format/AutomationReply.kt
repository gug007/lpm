package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationLiveRun
import cx.lpm.mobile.core.model.AutomationRunHere

/**
 * A message a conversation waits on an answer to. [text] is empty when it carries an
 * answer, which its question already shows.
 */
data class AutomationReply(val text: String, val follows: Long)

/** The conversation the run going now is a reply in; null for a fresh run. */
fun automationThreadAnswered(
    run: AutomationLiveRun?,
    threads: List<AutomationThread>
): AutomationThread? {
    val follows = run?.follows ?: return null
    return threads.firstOrNull { t -> t.entries.any { it.at == follows } }
}

/** What a conversation can see of its reply right now (iOS `AutomationReplyScene`). */
data class AutomationReplyScene(
    /** The reply the Mac says is being answered here, whoever sent it. */
    val live: AutomationReply?,
    /** Whether a run that may be this conversation's is going. */
    val running: Boolean,
    val messages: Int,
    val answered: Set<Long>,
    val historyReads: Int
) {
    companion object {
        fun of(
            thread: AutomationThread?,
            here: AutomationRunHere,
            historyReads: Int
        ): AutomationReplyScene {
            val run = here.run?.takeIf {
                automationThreadAnswered(it, listOfNotNull(thread)) != null
            }
            val live = run?.follows?.let { AutomationReply(run.question, it) }
            return AutomationReplyScene(
                live = live,
                // An older Mac doesn't say which conversation its run is in.
                running = live != null || (here.running && here.run == null),
                messages = thread?.entries?.size ?: 0,
                answered = thread?.replies.orEmpty().mapNotNullTo(HashSet()) { it.follows },
                historyReads = historyReads
            )
        }
    }
}

/**
 * The reply a conversation shows at its end, once: from when it's sent until its answer is
 * part of the history, or the run ended without one. The Mac says which one is under way;
 * what was sent from here fills in before it does, and for an older Mac that never says.
 */
data class AutomationReplyWatch(
    private val sent: AutomationReply? = null,
    private val sentAfter: Int = 0,
    private val last: AutomationReply? = null,
    private val sawRun: Boolean = false,
    /** How often the history had been read when the run ended. */
    private val readsAtEnd: Int? = null
) {
    fun failed(): AutomationReplyWatch = copy(sent = null)

    /**
     * Takes note of a change. A reply that just ended stays until its entry is read, or a
     * read since then shows there is none.
     */
    fun seeing(scene: AutomationReplyScene): AutomationReplyWatch {
        val waiting = sent ?: scene.live ?: last
        if (waiting != null && scene.live == null && landed(waiting, scene)) {
            return AutomationReplyWatch()
        }
        val seen = copy(last = scene.live ?: last)
        if (scene.running) return seen.copy(sawRun = true, readsAtEnd = null)
        if (!sawRun) return seen
        val reads = readsAtEnd ?: scene.historyReads
        if (scene.historyReads > reads) return AutomationReplyWatch()
        return seen.copy(readsAtEnd = reads)
    }

    fun reply(scene: AutomationReplyScene): AutomationReply? =
        (scene.live ?: sent ?: last)?.takeUnless { landed(it, scene) }

    private fun landed(reply: AutomationReply, scene: AutomationReplyScene): Boolean =
        reply.follows in scene.answered ||
            (scene.live == null && reply == sent && scene.messages > sentAfter)

    companion object {
        fun sending(text: String, after: AutomationThread) = AutomationReplyWatch(
            sent = AutomationReply(text, after.tail.at),
            sentAfter = after.entries.size
        )
    }
}
