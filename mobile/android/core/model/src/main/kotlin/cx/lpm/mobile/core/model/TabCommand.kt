package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The command a plain shell's tab runs or last ran, as its entry in `terminals` gives it. */
data class TabCommand(
    /** Empty for a tab named after it already. */
    val line: String,
    /** When it started, in Unix milliseconds, if the Mac saw it start. */
    val since: Long? = null,
    val code: Int? = null,
    /** When it ended. */
    val at: Long? = null
) {
    enum class End { Passed, Failed, Stopped }

    /** Null while it runs. Ctrl-C is neither a pass nor a failure. */
    val end: End?
        get() = when (code) {
            null -> null
            0 -> End.Passed
            INTERRUPTED -> End.Stopped
            else -> End.Failed
        }

    /** For how long it has run, or how long ago it ended. */
    val countsFrom: Long? get() = if (end == null) since else at

    companion object {
        private const val INTERRUPTED = 130

        fun parse(o: JsonObject?): TabCommand? = o?.let {
            TabCommand(
                line = it.string("line").orEmpty(),
                since = it.long("since"),
                code = it.int("code"),
                at = it.long("at")
            )
        }
    }
}
