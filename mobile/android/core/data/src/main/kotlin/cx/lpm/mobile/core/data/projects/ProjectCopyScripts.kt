package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.allowCopyScripts
import cx.lpm.mobile.core.data.client.requestCopyScripts
import cx.lpm.mobile.core.data.client.setCopyScripts
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.Project
import kotlinx.coroutines.flow.update

/*
 * The scripts a project's copies run: the original's choice, set from Duplicate's
 * Advanced section and saved when a field is left, as on the desktop (iOS
 * `AppModel+CopyScripts`).
 */

val ProjectsStore.canSetCopyScripts: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.COPY_SCRIPTS_FEATURE) == true

fun ProjectsStore.loadCopyScripts(project: Project) {
    if (canSetCopyScripts) client?.requestCopyScripts(project.name)
}

/** Saves what was typed, if it's news to the Mac. */
fun ProjectsStore.saveCopyScripts(project: Project, draft: CopyScriptsDraft) {
    val saved = state.value.copyScripts[project.name] ?: return
    val setup = (draft.setup ?: saved.setup.command).trim()
    val cleanup = (draft.cleanup ?: saved.cleanup.command).trim()
    if (!canSetCopyScripts || (setup == saved.setup.command && cleanup == saved.cleanup.command)) {
        return
    }
    val typed = saved.copy(
        setup = saved.setup.copy(command = setup),
        cleanup = saved.cleanup.copy(command = cleanup)
    )
    mutable.update { it.copy(copyScripts = it.copyScripts + (project.name to typed)) }
    client?.setCopyScripts(project.name, setup, cleanup)
}

fun ProjectsStore.allowCopyScripts(project: Project) {
    val shown = state.value.copyScripts[project.name] ?: return
    client?.allowCopyScripts(project.name, shown.setup.toAllow, shown.cleanup.toAllow)
}

/** A refused change drops what was typed, so it's read again when next asked for. */
internal fun ProjectsStore.applyCopyScripts(
    project: String,
    scripts: CopyScripts?,
    error: String?
) {
    if (scripts != null) {
        mutable.update { it.copy(copyScripts = it.copyScripts + (project to scripts)) }
        return
    }
    val wasSaving = project in state.value.copyScripts
    mutable.update { it.copy(copyScripts = it.copyScripts - project) }
    if (wasSaving && error != null) session.alerts.showError(error)
}
