package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.duplicateProject
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.CopiesLeft
import cx.lpm.mobile.core.model.CopiesRequest
import cx.lpm.mobile.core.model.CopiesStopped
import cx.lpm.mobile.core.model.sent
import cx.lpm.mobile.core.protocol.Inbound
import java.util.UUID
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/** The Mac takes a task of its own for each copy. */
val ProjectsStore.canPromptEachCopy: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.COPY_PROMPTS_FEATURE) == true

/**
 * Making a project's copies, and offering again the ones the Mac couldn't make (iOS
 * `AppModel+Copies`). [ProjectsStore]'s part.
 */
internal class ProjectCopies(
    private val session: MacSession,
    private val state: MutableStateFlow<ProjectsState>
) {
    private val asked = mutableMapOf<String, CopiesRequest>()

    fun make(request: CopiesRequest) {
        val reqId = UUID.randomUUID().toString()
        asked[reqId] = request
        val project = request.project
        val options = request.options.sent(project)
        state.update {
            it.copy(duplicateProgress = DuplicateProgress(project.label, 0, options.count))
        }
        session.client?.duplicateProject(project.name, options, reqId)
    }

    fun done(reply: Inbound.Duplicate) {
        val left = CopiesLeft.of(reply.reqId?.let(asked::remove), reply.left)
        val error = reply.error
        val warning = reply.warning
        val message = error ?: warning
        val stopped = if (left != null && message != null) {
            CopiesStopped(message, failed = error != null, left = left)
        } else {
            null
        }
        state.update {
            it.copy(duplicateProgress = null, copiesStopped = stopped ?: it.copiesStopped)
        }
        when {
            stopped != null -> Unit
            error != null -> session.alerts.showError(error)
            warning != null -> session.alerts.showNotice(warning)
        }
    }

    fun resume(left: CopiesLeft) = when (left) {
        is CopiesLeft.Edit -> state.update { it.copy(copiesAgain = left.request) }
        is CopiesLeft.Rest -> make(left.request)
    }

    fun reset() = asked.clear()
}
