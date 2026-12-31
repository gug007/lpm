package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationItem

/**
 * The chat's newest prompt while nothing of its answer is there yet, which Claude Code,
 * stopped now, puts back in its own input box. [item]: its entry, once the transcript has
 * it, and the [images] it holds.
 */
data class UnansweredPrompt(val text: String, val item: String? = null, val images: Int = 0) {
    companion object {
        fun of(list: ConversationList): UnansweredPrompt? {
            list.stillSending.lastOrNull { it.onItsWay }?.let { sent ->
                return if (sent.queued) null else UnansweredPrompt(sent.text)
            }
            // A thought isn't an answer yet.
            val last = list.items.lastOrNull { it.tool?.isThought != true } ?: return null
            val prompt = last.kind as? ConversationItem.Kind.Prompt ?: return null
            if (prompt.text.isEmpty()) return null
            return UnansweredPrompt(prompt.text, last.id, prompt.images)
        }
    }
}
