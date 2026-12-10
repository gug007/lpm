package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.setCopyPorts
import cx.lpm.mobile.core.model.COPY_PORT_STEP
import cx.lpm.mobile.core.model.Project

/*
 * Give each copy its own ports: the original's choice, set from Duplicate's Options
 * the moment it's flipped, as on the desktop (iOS `AppModel+CopyPorts`).
 */

val ProjectsStore.canSetCopyPorts: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.COPY_PORTS_FEATURE) == true

/**
 * The original and every copy of it wear the choice at once; the projects push
 * replaces it with what the Mac wrote, and a refusal re-asks for the list (wired
 * with the other replies).
 */
fun ProjectsStore.setCopyPorts(project: Project, on: Boolean) {
    val live = state.value.project(project.name) ?: project
    if (!canSetCopyPorts || on == (live.copyPorts != null)) return
    val original = if (live.isDuplicate) live.parentName else live.name
    val step = if (on) COPY_PORT_STEP else null
    state.value.projects
        .filter { it.name == original || it.parentName == original }
        .forEach { p -> updateProject(p.name) { it.withCopyPorts(step) } }
    client?.setCopyPorts(project.name, step)
}
