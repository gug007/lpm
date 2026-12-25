package cx.lpm.mobile.feature.notes.data

import cx.lpm.mobile.core.data.client.notesDeleteMessage
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.UndoWindow
import cx.lpm.mobile.core.model.NoteMessage
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Deleting notes with an Undo (iOS `NoteUndo`), reached through [NotesStore.deletes].
 * [isOpen] says whether a chat is on screen, and [onGone] that the Mac let a note go.
 */
class NoteDeletes internal constructor(
    private val session: MacSession,
    private val state: MutableStateFlow<NotesState>,
    private val isOpen: (project: String, chatId: String) -> Boolean,
    private val onGone: (project: String, id: String) -> Unit
) {
    private val window = UndoWindow(session.scope)
    private val timeout = GenerationTimeout<String>(session.scope)

    /**
     * Deletes it: it leaves the chat at once but reaches the Mac only once the undo window
     * passes, which another delete restarts, so Undo has nothing to put back.
     */
    fun remove(project: String, note: NoteMessage) {
        if (state.value.isDeleted(project, note.id)) return
        state.update {
            it.copy(
                noteError = it.noteError - notesKey(project, note.id),
                deleting = it.deleting + DeletedNote(project, note.chatId, note.id)
            )
        }
        window.restart(::flush)
    }

    fun undo() {
        window.cancel()
        state.update { it.copy(deleting = emptyList()) }
    }

    /** Sends the deletes still waiting on their undo now. */
    fun flush() {
        val gone = state.value.deleting
        if (gone.isEmpty()) return
        window.cancel()
        // Both at once: between the two the notes would show again.
        state.update { s ->
            s.copy(
                deleting = emptyList(),
                deletesSent = s.deletesSent + gone.associateBy { notesKey(it.project, it.id) }
            )
        }
        gone.forEach(::send)
    }

    internal fun finish(project: String, id: String, error: String?) {
        val key = notesKey(project, id)
        timeout.cancel(key)
        val note = state.value.deletesSent[key]
        if (error != null && ALREADY_GONE !in error) {
            fail(project, id, note?.chatId, error)
            return
        }
        state.update { it.withoutNote(project, id).copy(deletesSent = it.deletesSent - key) }
        onGone(project, id)
    }

    /**
     * The answer to these went with the connection, so nobody knows if the Mac heard.
     * Asking twice does no harm.
     */
    internal fun onConnectionReset() = state.value.deletesSent.values.forEach(::send)

    internal fun reset() {
        window.cancel()
        timeout.cancelAll()
    }

    private fun send(note: DeletedNote) {
        session.client?.notesDeleteMessage(note.project, note.id)
        timeout.arm(notesKey(note.project, note.id), TIMEOUT_MS) {
            fail(note.project, note.id, note.chatId, TIMED_OUT)
        }
    }

    /**
     * The note is back in its chat; what went wrong is said there, or on the list of chats
     * when that chat isn't open.
     */
    private fun fail(project: String, id: String, chatId: String?, message: String) {
        val key = notesKey(project, id)
        val elsewhere = chatId != null && !isOpen(project, chatId)
        state.update {
            it.copy(
                deletesSent = it.deletesSent - key,
                chatError = if (elsewhere) it.chatError + (project to message) else it.chatError,
                noteError = if (elsewhere) it.noteError else it.noteError + (key to message),
                errorTick = it.errorTick + 1
            )
        }
    }

    private companion object {
        const val TIMEOUT_MS = 30_000L
        const val TIMED_OUT = "Deleting the note timed out. Try again."

        // Deleted on the Mac or another phone meanwhile, or with its chat.
        const val ALREADY_GONE = "no rows in result set"
    }
}
