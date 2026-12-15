package cx.lpm.mobile.core.model

/**
 * How much of the agent's work a chat [shows], kept on the phone for every chat: in focus
 * only the prompts and the agent's answers, in normal each turn's work on one line, in
 * detailed every step, thought and edit open. The desktop's chatView.
 */
enum class ConversationViewMode(val rawValue: String, val label: String, val shows: String) {
    Focus("focus", "Focus", "Only your prompts and the answers"),
    Normal("normal", "Normal", "Each turn's work on one line"),
    Detailed("detailed", "Detailed", "Every step, thought and edit open");

    companion object {
        /** What was saved; missing or unknown is normal. */
        fun of(rawValue: String?): ConversationViewMode =
            entries.firstOrNull { it.rawValue == rawValue } ?: Normal
    }
}
