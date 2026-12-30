package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.feature.terminal.composer.ComposerSessions
import cx.lpm.mobile.feature.terminal.composer.TodoNotice
import cx.lpm.mobile.feature.terminal.composer.tell

/**
 * Keeps words of [term]'s chat as a to-do of its project, and has its composer say where;
 * false when there's no Mac to keep it.
 */
internal fun MacSession.keepAsTodo(term: TerminalInfo, words: String): Boolean {
    val composer = store<ComposerSessions>().store(term.id, term.project, term.label)
    if (!state.value.isReady && !state.value.demoMode) {
        composer.tell(TodoNotice.Offline)
        return false
    }
    store<TodosStore>().add(term.project, words)
    val project = store<ProjectsStore>().state.value.projectLabel(term.project)
    composer.tell(TodoNotice.Saved(project.ifEmpty { TodoListing.INBOX }))
    return true
}
