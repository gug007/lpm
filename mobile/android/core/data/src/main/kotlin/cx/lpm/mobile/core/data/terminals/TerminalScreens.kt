package cx.lpm.mobile.core.data.terminals

/** What a terminal screen hands the store so the stream and composer reach its web view. */
class TerminalHooks(
    val seed: (cols: Int, rows: Int, data: String, reset: Boolean) -> Unit,
    val output: (String) -> Unit,
    val submit: (String) -> Unit,
    val capture: (lines: Int, done: (String) -> Unit) -> Unit,
    /** Whether a message submitted here is still on its way into the terminal. */
    val submitting: () -> Boolean = { false },
    /** Types what waited while another copy typed. */
    val resume: () -> Unit = {},
    /** The size the terminal now has. */
    val size: (cols: Int, rows: Int) -> Unit = { _, _ -> }
)

/**
 * The screens showing each terminal, oldest first. Two can show the same terminal
 * for a moment — a notification pushes a fresh copy while the one opened from the
 * list is still closing — so the hooks follow the newest copy, and only the last
 * copy to close lets the stream go. One that was left stays, out of sight, for as
 * long as a message is on its way through it.
 */
class TerminalScreens {
    enum class Closed {
        /** Another copy closed; the newest one in sight keeps the stream. */
        Covered,

        /** The newest copy closed and an older one is showing again. */
        Revealed,

        /** Nobody sees the terminal any more, but one that was left still reads it. */
        Unseen,

        /** No screen shows the terminal any more. */
        Last
    }

    private class Screen(val key: Any, val hooks: TerminalHooks) {
        var left = false
    }

    private val stacks = mutableMapOf<String, MutableList<Screen>>()

    // The copy whose messages are being typed into each terminal.
    private val typing = mutableMapOf<String, Any>()

    /** The newest copy in sight. */
    fun current(id: String): TerminalHooks? = newest(id)?.hooks

    /** The newest copy in sight, and any other that a message is still on its way through. */
    fun live(id: String): List<TerminalHooks> {
        val stack = stacks[id] ?: return emptyList()
        stack.singleOrNull()?.takeUnless { it.left }?.let { return listOf(it.hooks) }
        val newest = newest(id)
        return stack.filter { it === newest || it.hooks.submitting() }
            .map { it.hooks }
    }

    fun open(id: String, key: Any, hooks: TerminalHooks) {
        stacks.getOrPut(id) { mutableListOf() } += Screen(key, hooks)
    }

    /** Nobody sees the copy from here on, though it isn't closed yet. */
    fun leave(id: String, key: Any): Closed {
        val screen = stacks[id]?.firstOrNull { it.key === key } ?: return Closed.Covered
        val wasNewest = screen === newest(id)
        screen.left = true
        return closed(id, wasNewest)
    }

    fun close(id: String, key: Any): Closed {
        val stack = stacks[id] ?: return Closed.Last
        val screen = stack.firstOrNull { it.key === key } ?: return Closed.Covered
        val wasNewest = screen === newest(id)
        stack.remove(screen)
        if (stack.isEmpty()) stacks.remove(id)
        typed(id, key)
        return closed(id, wasNewest)
    }

    private fun newest(id: String): Screen? = stacks[id]?.lastOrNull { !it.left }

    private fun closed(id: String, wasNewest: Boolean): Closed = when {
        id !in stacks -> Closed.Last
        !wasNewest -> Closed.Covered
        newest(id) != null -> Closed.Revealed
        else -> Closed.Unseen
    }

    /**
     * Whether the copy may type its messages now: two typing at once would run into each
     * other in the agent's box.
     */
    fun mayType(id: String, key: Any): Boolean = typing.getOrPut(id) { key } === key

    /** The copy's messages are in: another that waited types its own. */
    fun typed(id: String, key: Any) {
        if (typing[id] !== key) return
        typing.remove(id)
        stacks[id]?.toList()?.forEach { it.hooks.resume() }
    }
}
