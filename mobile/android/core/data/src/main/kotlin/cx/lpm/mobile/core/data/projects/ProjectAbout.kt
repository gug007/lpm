package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.setProjectAbout
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.trimmingWhitespace

/*
 * A project's About: a few lines on what it's for, with the links to its ticket or
 * thread, set in Duplicate or from the project's menu (iOS `AppModel+About`).
 */

val ProjectsStore.canEditAbout: Boolean
    get() = client?.hostFeatures?.contains(LpmClient.PROJECT_ABOUT_FEATURE) == true

/**
 * The row wears the new About at once; the projects push replaces it with what the
 * Mac wrote, and a refusal re-asks for the list (wired with the other replies).
 */
fun ProjectsStore.setProjectAbout(project: Project, about: String) {
    val trimmed = about.trimmingWhitespace()
    if (!canEditAbout || trimmed == project.about) return
    updateProject(project.name) { it.withAbout(trimmed) }
    client?.setProjectAbout(project.name, trimmed)
}
