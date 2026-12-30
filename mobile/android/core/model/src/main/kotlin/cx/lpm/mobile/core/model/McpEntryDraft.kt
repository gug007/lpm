package cx.lpm.mobile.core.model

import java.util.concurrent.atomic.AtomicLong

private val nextEntryId = AtomicLong(1)

data class McpEntryDraft(
    val key: String,
    /** Read from the agent's shell environment, [value] naming the variable. */
    val fromShell: Boolean = false,
    /** Typed text, or the variable's name; "" with [hidden] keeps the value there. */
    val value: String,
    /** A value is written in the file and wasn't sent here. */
    val hidden: Boolean = false,
    /** The key the kept value is under in the file. */
    val was: String? = null,
    val id: Long = nextEntryId.getAndIncrement()
) {
    /** Typed into a field that hides it: kept in the file, or named like a secret. */
    val looksSecret: Boolean get() = hidden || (namedSecret && "\${" !in value)

    /** A key, token or password that is, or on saving would be, in the file as text. */
    val isSecretText: Boolean
        get() {
            if (fromShell || (value.isEmpty() && !hidden) || "\${" in value) return false
            return namedSecret || LONG_WORD.matches(value)
        }

    private val namedSecret: Boolean get() = SECRET_KEY.containsMatchIn(key)

    /**
     * The variable it reads from the shell unless told another: its own name, spelled the
     * way a shell takes one.
     */
    val shellName: String
        get() {
            if (key.isEmpty() || VAR.matches(key)) return key
            val spelled = key.replace(NOT_VAR, "_")
            return (if (spelled.first().isDigit()) "_$spelled" else spelled).uppercase()
        }

    fun readFromShell(): McpEntryDraft = copy(fromShell = true, value = shellName)

    companion object {
        private val SECRET_KEY = Regex(
            "key|token|secret|pass|auth|credential|cookie|pat\\b|^pat|sk_",
            RegexOption.IGNORE_CASE
        )
        private val LONG_WORD = Regex("^\\S{20,}$")
        private val VAR = Regex("^[A-Za-z_][A-Za-z0-9_]*$")
        private val NOT_VAR = Regex("[^A-Za-z0-9_]")
        private val SHELL = Regex("^\\$\\{([A-Za-z_][A-Za-z0-9_]*)\\}$")

        fun blank(key: String = "", value: String = "") = McpEntryDraft(key = key, value = value)

        fun of(e: McpFormEntry) = McpEntryDraft(
            key = e.key,
            fromShell = e.fromShell != null,
            value = e.fromShell ?: e.value.orEmpty(),
            hidden = e.hidden,
            was = if (e.hidden) e.key else null
        )

        /** `${NAME}` alone is a shell variable; anything else is the value itself. */
        fun pasted(e: McpPastedEntry): McpEntryDraft {
            val shell = SHELL.find(e.value)
            return McpEntryDraft(
                key = e.key,
                fromShell = shell != null,
                value =
                    shell?.groupValues?.get(1) ?: e.value
            )
        }
    }
}
