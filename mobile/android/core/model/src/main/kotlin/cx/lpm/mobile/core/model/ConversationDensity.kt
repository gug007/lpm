package cx.lpm.mobile.core.model

/**
 * How an agent's conversation is laid out (the "…" menu's View › Layout), kept on the
 * phone for every conversation: compact unless comfortable was picked. Compact draws
 * steps as plain lines, as the terminal does, each thought at the end of the step it came
 * with. The desktop's chatDensity.
 */
enum class ConversationDensity(val rawValue: String, val label: String) {
    Comfortable("comfortable", "Comfortable"),
    Compact("compact", "Compact");

    companion object {
        /** What was saved; missing or unknown is compact. */
        fun of(rawValue: String?): ConversationDensity =
            entries.firstOrNull { it.rawValue == rawValue } ?: Compact
    }
}
