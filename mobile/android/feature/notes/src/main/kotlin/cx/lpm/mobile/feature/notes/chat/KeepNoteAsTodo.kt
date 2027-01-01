package cx.lpm.mobile.feature.notes.chat

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.NoteMessage
import cx.lpm.mobile.core.model.TodoListing

internal const val TODO_OFFLINE = "Couldn't save the to-do. Lost the connection to the Mac."

/**
 * Keeps [note] of [project] as a to-do there, with its pictures; the name of the list it
 * went to, or null when there's no Mac to keep it.
 */
internal fun MacSession.keepNoteAsTodo(project: String, note: NoteMessage): String? {
    if (!state.value.isReady && !state.value.demoMode) return null
    val pictures = note.attachments.orEmpty().filter { it.mimeType.startsWith("image/") }
    store<TodosStore>().add(project, note.text, pictures = pictures)
    val label = store<ProjectsStore>().state.value.projectLabel(project)
    return label.ifEmpty { TodoListing.INBOX }
}
