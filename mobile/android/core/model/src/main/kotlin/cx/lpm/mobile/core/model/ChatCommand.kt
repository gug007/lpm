package cx.lpm.mobile.core.model

/**
 * Claude Code commands a tab's chat answers itself rather than have the agent open a
 * panel in the terminal under it: /rewind picks a prompt in the chat, and /status
 * shows what Claude's own panel says (iOS `ChatCommand`).
 */
enum class ChatCommand {
    Rewind,
    Status;

    companion object {
        fun of(text: String): ChatCommand? = when (text.trim()) {
            "/rewind" -> Rewind
            "/status" -> Status
            else -> null
        }
    }
}
