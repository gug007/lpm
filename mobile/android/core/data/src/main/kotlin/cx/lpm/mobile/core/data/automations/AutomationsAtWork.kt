package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.automationsAtWork
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged

/** The automations running or waiting for an answer, by the project they show under. */
fun AutomationsStore.atWork(
    projects: Flow<ProjectsState>
): Flow<Map<String, List<AutomationAtWork>>> = combine(state, projects) { a, p ->
    automationsAtWork(a.jobs, p.projects.mapTo(HashSet()) { it.name })
}.distinctUntilChanged()

/** Stops the run [line] stands for, in its own project only. */
fun AutomationsStore.stop(line: AutomationAtWork) {
    state.value.jobs
        .firstOrNull { it.id == line.jobId && line.project in it.runTargets }
        ?.let { stop(it, line.project) }
}
