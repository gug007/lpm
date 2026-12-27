package cx.lpm.mobile.core.model

/**
 * Who a port already belongs to, for one about to be written into a service, and the
 * next one nobody has (iOS `PortClaim`): ports are compared as the config writes them
 * within the project, and as they are listened on (a copy may move its own) with every
 * other project on the same computer.
 */
data class PortClaim(
    val port: Int,
    val service: String,
    /** The other project's label; empty when it is this one's own service. */
    val projectLabel: String,
    /** 0 when there is none left. */
    val next: Int
)

private const val MAX_PORT = 65_535

private val Service.writtenPort: Int get() = configPort ?: port
private val Project.family: String get() = parentName.ifEmpty { name }

/**
 * Who has [port], for one of the project's services; [others] are the rest of them.
 * [savedPort] is the one the service already had, held only against its own project:
 * projects are often run one at a time on the same port.
 */
fun Project.portClaim(
    port: Int,
    savedPort: Int,
    others: List<Service>,
    projects: List<Project>
): PortClaim? {
    if (port <= 0) return null
    val neighbors = neighborsIn(projects)
    val listened = port + (portOffset ?: 0)
    val own = others.firstOrNull { it.writtenPort == port }
    val (service, label) = if (own != null) {
        own.name to ""
    } else {
        neighbors.takeIf { port != savedPort }.orEmpty().firstNotNullOfOrNull { p ->
            p.allServices.firstOrNull { it.port == listened }?.let { it.name to p.label }
        } ?: return null
    }
    return PortClaim(port, service, label, nextFreePort(port, others, neighbors))
}

/**
 * Copies of one project share its ports by design, and an SSH project's are on its own
 * server.
 */
private fun Project.neighborsIn(projects: List<Project>): List<Project> = if (isRemote) {
    emptyList()
} else {
    projects.filter { it.name != name && !it.isRemote && it.family != family }
}

private fun Project.nextFreePort(port: Int, others: List<Service>, neighbors: List<Project>): Int {
    val offset = portOffset ?: 0
    val inProject = (others.map { it.writtenPort } + actions.flatMap { it.ports }).toSet()
    val onComputer = neighbors.flatMap { p ->
        p.allServices.map { it.port } + p.actions.flatMap { it.ports }
    }.toSet()
    return (port + 1..MAX_PORT - offset)
        .firstOrNull { it !in inProject && it + offset !in onComputer } ?: 0
}
