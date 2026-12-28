package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.UnansweredPrompt
import cx.lpm.mobile.core.data.conversation.UndoTurnStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.TerminalInfo
import kotlinx.coroutines.launch

/**
 * A sent prompt the composer's text replaces, by its conversation entry, and when it was
 * sent; with what the message box held before it came in, which Cancel puts back.
 */
data class ComposerEdit(
    val item: String,
    val at: Long?,
    val draft: String = "",
    val pictures: List<String> = emptyList()
)

/**
 * "Edit and Resend": the prompt's words and pictures go to [term]'s composer. Where Claude
 * Code can rewind, the composer then edits that prompt, so its Send takes the prompt's place.
 */
internal fun MacSession.editPrompt(term: TerminalInfo, text: String, item: String, images: Int) {
    val composer = store<ComposerSessions>().store(term.id, term.project, term.label)
    val draft = composer.current.text
    val pictures = composer.current.attachments.map { it.id }
    composer.appendParagraph(text)
    composer.askFocus()
    val conversations = store<ConversationStore>()
    if (conversations.canRewind(term.cli)) {
        val at = conversations.state.value.lists[term.id]?.items?.firstOrNull { it.id == item }?.at
        composer.edit(ComposerEdit(item, at, draft, pictures))
        store<AskAnswerStore>().clear(term.id)
    }
    addPictures(term, item, images)
}

/** A prompt Claude went back to before goes to [term]'s composer, with its pictures. */
internal fun MacSession.putBackPrompt(term: TerminalInfo, text: String, item: String, images: Int) {
    store<ComposerSessions>().store(term.id, term.project, term.label).appendParagraph(text)
    addPictures(term, item, images)
}

/** A prompt Claude handed back as it stopped goes to [term]'s composer, with its pictures. */
internal fun MacSession.takeBack(term: TerminalInfo, prompt: UnansweredPrompt) {
    val composer = store<ComposerSessions>().store(term.id, term.project, term.label)
    val conversations = store<ConversationStore>()
    val entry = conversations.state.value.lists[term.id]?.items?.firstOrNull {
        it.id == prompt.item
    }
    if (entry?.cut == true) {
        scope.launch {
            val whole = conversations.readWholePrompt(term.id, term.project, entry)
            if (whole == null) store<UndoTurnStore>().promptUnread(term.id)
            composer.appendParagraph(ConversationAgentsTray.typed(whole ?: prompt.text))
        }
    } else {
        composer.appendParagraph(ConversationAgentsTray.typed(prompt.text))
    }
    prompt.item?.let { addPictures(term, it, prompt.images) }
}

private fun MacSession.addPictures(term: TerminalInfo, item: String, images: Int) {
    val conversations = store<ConversationStore>()
    if (!conversations.showsImages) return
    store<ComposerSessions>().store(term.id, term.project, term.label)
        .addPictures(images) { conversations.imageData(term.id, term.project, item, it) }
}
