package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.agentRow

/**
 * Whether [terminal]'s agent waits for an answer, which anything typed there would give it: not
 * while its message box is still up beside the question.
 */
fun MacSession.agentAsks(project: String, terminal: String): Boolean {
    val shown = store<ProjectsStore>().state.value.project(project) ?: return false
    val row = agentRow(shown, terminal, now = 0)?.takeIf { it.state == AgentState.NeedsYou }
        ?: return false
    val read = stores.filterIsInstance<AgentDialogStore>().singleOrNull()
        ?.state?.value?.read(terminal, row.id)
    return read?.dialog?.aside != true
}
