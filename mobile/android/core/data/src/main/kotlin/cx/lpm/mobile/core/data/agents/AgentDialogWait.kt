package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.session.GenerationTimeout
import kotlinx.coroutines.delay

/**
 * The tabs whose waiting card is on screen (iOS `AgentDialogStore.follow`): a question
 * answered on the Mac, or the next one asked in the same wait, draws without a report of
 * its own, so the screen is read again, at most once a second, while the terminal draws,
 * and every few seconds where it isn't streamed here, as in the project list.
 */
internal class AgentDialogWait(
    private val timers: GenerationTimeout<String>,
    private val busy: (terminal: String) -> Boolean,
    private val read: (project: String, terminal: String) -> Unit
) {
    /** Their project, by terminal id. */
    private val waiting = mutableMapOf<String, String>()

    /** How many waiting cards of each of them are on screen. */
    private val views = mutableMapOf<String, Int>()

    /** Terminals that drew since their question was last asked for. */
    private val drawn = mutableSetOf<String>()

    /** Terminals read again since the last slow look. */
    private val asked = mutableSetOf<String>()

    /**
     * Reads [terminal]'s screen as it draws until the card leaves the screen: [quick]
     * first, then a look every few seconds.
     */
    suspend fun follow(project: String, terminal: String, quick: suspend () -> Unit) {
        waiting[terminal] = project
        views[terminal] = (views[terminal] ?: 0) + 1
        try {
            quick()
            while (true) {
                delay(LOOK_MS)
                if (!asked.remove(terminal)) ask(project, terminal)
            }
        } finally {
            val left = (views[terminal] ?: 1) - 1
            if (left > 0) {
                views[terminal] = left
            } else {
                views -= terminal
                waiting -= terminal
                drawn -= terminal
                asked -= terminal
            }
        }
    }

    fun drew(terminal: String) {
        val project = waiting[terminal] ?: return
        if (!drawn.add(terminal)) return
        timers.arm("wait/$terminal", READ_MS) {
            if (drawn.remove(terminal)) {
                asked += terminal
                ask(project, terminal)
            }
        }
    }

    private fun ask(project: String, terminal: String) {
        if (!busy(terminal)) read(project, terminal)
    }

    fun reset() {
        drawn.clear()
        asked.clear()
    }

    private companion object {
        const val READ_MS = 1_000L
        const val LOOK_MS = 3_000L
    }
}
