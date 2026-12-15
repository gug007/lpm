package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.session.GenerationTimeout
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first

/**
 * The tabs whose waiting card is on screen (iOS `AgentDialogStore.follow`): a question
 * answered on the Mac, or the next one asked in the same wait, draws without a report of
 * its own, so the screen is read again, at most once a second, while the terminal draws,
 * and every few seconds where it isn't streamed here, as in the project list. Read only
 * while the app is on screen, at once when it comes back, and once per tab however many
 * of its cards show.
 */
internal class AgentDialogWait(
    private val timers: GenerationTimeout<String>,
    private val onScreen: StateFlow<Boolean>,
    private val busy: (terminal: String) -> Boolean,
    private val read: (project: String, terminal: String) -> Unit
) {
    /** Their project, by terminal id. */
    private val waiting = mutableMapOf<String, String>()

    /** The cards on screen for each of them; the first one reads. */
    private val cards = mutableMapOf<String, MutableList<Any>>()

    /** The wait each of them was first read for. */
    private val firstRead = mutableMapOf<String, String>()

    /** Terminals that drew since their question was last asked for. */
    private val drawn = mutableSetOf<String>()

    /** Terminals read again since the last slow look. */
    private val asked = mutableSetOf<String>()

    /**
     * Reads [terminal]'s screen as it draws until the card leaves the screen: [quick]
     * first, unless another card of the same wait did, then a look every few seconds.
     */
    suspend fun follow(project: String, terminal: String, key: String, quick: suspend () -> Unit) {
        val card = Any()
        waiting[terminal] = project
        cards.getOrPut(terminal) { mutableListOf() } += card
        try {
            if (firstRead[terminal] != key) {
                firstRead[terminal] = key
                quick()
            }
            while (true) {
                if (shown() && leads(card, terminal)) {
                    asked -= terminal
                    ask(project, terminal)
                }
                delay(LOOK_MS)
                if (onScreen.value && leads(card, terminal) && !asked.remove(terminal)) {
                    ask(project, terminal)
                }
            }
        } finally {
            leave(card, terminal)
        }
    }

    /** Waits while the app is away. True when it had to. */
    suspend fun shown(): Boolean {
        if (onScreen.value) return false
        onScreen.first { it }
        return true
    }

    fun drew(terminal: String) {
        val project = waiting[terminal] ?: return
        if (!onScreen.value || !drawn.add(terminal)) return
        timers.arm("wait/$terminal", READ_MS) {
            if (drawn.remove(terminal) && onScreen.value) {
                asked += terminal
                ask(project, terminal)
            }
        }
    }

    private fun ask(project: String, terminal: String) {
        if (!busy(terminal)) read(project, terminal)
    }

    private fun leads(card: Any, terminal: String) = cards[terminal]?.firstOrNull() === card

    private fun leave(card: Any, terminal: String) {
        val left = cards[terminal]?.apply { remove(card) }
        if (!left.isNullOrEmpty()) return
        cards -= terminal
        waiting -= terminal
        firstRead -= terminal
        drawn -= terminal
        asked -= terminal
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
