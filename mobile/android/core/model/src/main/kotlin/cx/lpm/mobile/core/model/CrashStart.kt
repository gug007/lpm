package cx.lpm.mobile.core.model

/**
 * Where a crashed service's log is read from (iOS `CrashStart`): the first line of its
 * last error, or its last few lines when it printed none.
 */
object CrashStart {
    const val LAST_LINES = 6

    fun line(log: String): Int {
        val lines = LogSeverity.lines(log)
        LogSeverity.errorBlocks(lines).lastOrNull()?.let { return it.first() }
        val end = lines.indexOfLast { it.isNotBlank() }.coerceAtLeast(0) + 1
        return (end - LAST_LINES).coerceAtLeast(0)
    }

    /** Where that line starts in [log]. */
    fun offset(log: String): Int {
        var at = 0
        repeat(line(log)) { at = log.indexOf('\n', at) + 1 }
        return at
    }
}
