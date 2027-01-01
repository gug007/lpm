package cx.lpm.mobile.core.data.config

import cx.lpm.mobile.core.model.Project

/**
 * An action, a service or a profile deleted here: out of sight at once, though the Mac
 * hears only once its undo passes (iOS `ConfigDelete`).
 */
data class ConfigDelete(
    val kind: Kind,
    /** The project as it was, to put the entry back from. */
    val project: Project,
    val key: String,
    val label: String
) {
    enum class Kind { Service, Profile, Action }

    fun hiddenFrom(projects: List<Project>): List<Project> =
        projects.map { if (it.name == project.name) hiddenFrom(it) else it }

    private fun hiddenFrom(p: Project): Project = when (kind) {
        Kind.Service -> p.copy(allServices = p.allServices.filterNot { it.name == key })
        Kind.Profile -> p.copy(profiles = p.profiles.filterNot { it.name == key })
        Kind.Action -> p.copy(actions = p.actions.filterNot { it.name == key })
    }

    /** [p] with the entry where it was. */
    fun putBack(p: Project): Project = p.copy(
        allServices = project.allServices,
        profiles = project.profiles,
        actions = project.actions
    )
}
