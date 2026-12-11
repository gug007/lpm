package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.session.GenerationTimeout
import kotlinx.coroutines.awaitCancellation

/**
 * The tabs whose chat is on screen while the agent is neither at work nor waiting (iOS
 * `AgentDialogStore.followStart`): what an agent asks before it starts, such as whether
 * to trust the folder, comes with no report that it waits, so the screen is read as the
 * chat shows and again a moment after each time the terminal draws (the desktop's
 * useScreenAsk).
 */
internal class AgentDialogStart(
    private val timers: GenerationTimeout<String>,
    private val read: (project: String, terminal: String) -> Unit
) {
    /** Their project, by terminal id. */
    private val starting = mutableMapOf<String, String>()

    /** How many chats of each of them read it on screen. */
    private val views = mutableMapOf<String, Int>()

    /** Terminals that drew since their question was last asked for. */
    private val drawn = mutableSetOf<String>()

    operator fun contains(terminal: String): Boolean = terminal in starting

    /** Reads [terminal]'s screen until the chat leaves the screen. */
    suspend fun follow(project: String, terminal: String) {
        starting[terminal] = project
        views[terminal] = (views[terminal] ?: 0) + 1
        read(project, terminal)
        try {
            awaitCancellation()
        } finally {
            val left = (views[terminal] ?: 1) - 1
            if (left > 0) {
                views[terminal] = left
            } else {
                views -= terminal
                starting -= terminal
                drawn -= terminal
            }
        }
    }

    fun drew(terminal: String) {
        val project = starting[terminal] ?: return
        if (!drawn.add(terminal)) return
        timers.arm("start/$terminal", READ_MS) {
            if (drawn.remove(terminal)) read(project, terminal)
        }
    }

    fun reset() {
        drawn.clear()
    }

    private companion object {
        // A dialog draws in a few writes.
        const val READ_MS = 400L
    }
}
