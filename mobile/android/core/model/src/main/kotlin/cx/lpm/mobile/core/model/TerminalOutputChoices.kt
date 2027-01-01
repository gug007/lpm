package cx.lpm.mobile.core.model

/** The last [command] a terminal's shell finished, and copying what it printed. */
class LastOutputChoice(val command: String, val onCopy: () -> Unit)

/**
 * What a terminal's menu does with its output: [onFind] finds in it, null while it isn't
 * live here, and [last] copies its last command's, null without one.
 */
class TerminalOutputChoices(val onFind: (() -> Unit)? = null, val last: LastOutputChoice? = null)
