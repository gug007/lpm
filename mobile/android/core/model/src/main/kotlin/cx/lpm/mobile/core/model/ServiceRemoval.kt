package cx.lpm.mobile.core.model

/**
 * What deleting a service does, as the desktop's question says it: a running one is
 * stopped first, and the profiles that list it go on without it (iOS `ServiceRemoval`).
 */
data class ServiceRemoval(
    val service: String,
    val running: Boolean = false,
    /** Profiles that start without it. */
    val shortened: List<String> = emptyList(),
    /** Profiles it was the last service of. */
    val emptied: List<String> = emptyList()
)

/** [macStops]: an older Mac only edits the config, and leaves it running. */
fun Project.removalOf(service: String, macStops: Boolean): ServiceRemoval {
    val (shortened, emptied) = profiles.filter { service in it.services }
        .partition { profile -> profile.services.any { it != service } }
    return ServiceRemoval(
        service = service,
        running = macStops && service in liveServiceNames,
        shortened = shortened.map { it.name },
        emptied = emptied.map { it.name }
    )
}
