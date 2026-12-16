package cx.lpm.mobile.core.model

/**
 * How much of the agent's work a chat shows, kept on the phone for every chat: in focus
 * only the prompts and the agent's answers, in normal each turn's work on one line, in
 * detailed every step, thought and edit open. The desktop's chatView.
 */
enum class ConversationViewMode(val rawValue: String, val label: String) {
    Focus("focus", "Focus"),
    Normal("normal", "Normal"),
    Detailed("detailed", "Detailed");

    companion object {
        /** What was saved; missing or unknown is normal. */
        fun of(rawValue: String?): ConversationViewMode =
            entries.firstOrNull { it.rawValue == rawValue } ?: Normal
    }
}
