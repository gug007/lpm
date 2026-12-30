package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

/** Saves a new automation, which the list then offers to run. */
fun AutomationsStore.create(id: String, job: JsonObject) {
    val name = job.string("label") ?: id
    mutable.update { it.copy(creating = AutomationCreated(id, name)) }
    saveJob(id, source = "global", project = "", job = job)
}

/** Removes an automation from the list, with no editor open to tell of a failure. */
fun AutomationsStore.remove(job: AutomationJob, copies: Boolean) {
    mutable.update { it.copy(removing = true) }
    deleteJob(job.id, job.source, job.project, copies)
}

fun AutomationsStore.dismissCreated() = mutable.update { it.copy(created = null) }

internal fun AutomationsState.withSaved(id: String): AutomationsState =
    copy(created = creating?.takeIf { it.id == id } ?: created, creating = null)

internal fun AutomationsState.withFailedMutation(error: String): AutomationsState = if (removing) {
    copy(creating = null, removing = false, error = error)
} else {
    copy(creating = null, mutationError = error)
}
