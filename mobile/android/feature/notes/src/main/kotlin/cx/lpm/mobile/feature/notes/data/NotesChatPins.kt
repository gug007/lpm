package cx.lpm.mobile.feature.notes.data

import cx.lpm.mobile.core.model.NoteChat

internal fun pinTimedOut(pinned: Boolean): String = if (pinned) {
    "Pinning the chat timed out. Try again."
} else {
    "Unpinning the chat timed out. Try again."
}

/** A pin or unpin answered: the chat takes its place in its new group, or [error] shows. */
internal fun NotesState.withChatPinned(
    project: String,
    chatId: String,
    pinned: Boolean,
    error: String?
): NotesState {
    val done = chatMutationFinished(notesKey(project, chatId), project, error)
    if (error != null) return done
    return done.withChatsReordered(project) { chat ->
        if (chat.id == chatId) chat.copy(pinned = pinned) else chat
    }
}

/** A note just went into this chat, so it is the newest of its group. */
internal fun NotesState.withChatTouched(project: String, chatId: String, ts: Long): NotesState =
    withChatsReordered(project) { chat ->
        if (chat.id == chatId) chat.copy(updatedAt = maxOf(chat.updatedAt, ts)) else chat
    }

private fun NotesState.withChatsReordered(
    project: String,
    change: (NoteChat) -> NoteChat
): NotesState {
    val list = chats[project] ?: return this
    return copy(chats = chats + (project to NoteChat.ordered(list.map(change))))
}
