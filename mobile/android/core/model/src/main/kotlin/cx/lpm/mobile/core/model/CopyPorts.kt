package cx.lpm.mobile.core.model

/*
 * Each copy on its own ports, as the Mac moves them (copyports.rs): the original's
 * ports up by the copy's slot times the step (iOS `CopyPorts`, the desktop's
 * copyPorts.ts).
 */

/** How far apart the switch puts copies' ports: 3000 becomes 3100, 3200… */
const val COPY_PORT_STEP = 100

/** One of the original's services that listens on a port, as its config writes it. */
data class PortedService(
    val name: String,
    val port: Int,
    /** Its command names the port itself, so it starts there whatever $PORT says. */
    val fixed: Boolean
)

/** The project a copy was made from, or the project itself. */
fun Project.originalIn(projects: List<Project>): Project =
    if (isDuplicate) projects.firstOrNull { it.name == parentName } ?: this else this

fun Project.portedServices(): List<PortedService> = allServices.mapNotNull { s ->
    val port = s.configPort ?: s.port
    if (port > 0) PortedService(s.name, port, namesPort(s.configCmd, port)) else null
}

/** The slots the next [count] copies take: the lowest ones no copy holds. */
fun nextCopySlots(copies: List<Project>, step: Int, count: Int): List<Int> {
    val taken = copies.mapNotNull { c ->
        c.portOffset?.takeIf { step > 0 && it % step == 0 }?.div(step)
    }.filter { it > 0 }.toSet()
    return generateSequence(1) { it + 1 }.filterNot { it in taken }.take(count).toList()
}

/** "3100 · 3200 · 3300…": where a port lands in the copies about to be made. */
fun copyPortPlan(port: Int, slots: List<Int>, step: Int, shown: Int = 3): String =
    slots.take(shown).joinToString(" · ") { (port + it * step).toString() } +
        if (slots.size > shown) "…" else ""

/** `web  3000 → 3100`, the names padded so the ports line up in a monospaced font. */
fun copyPortLines(services: List<PortedService>, slots: List<Int>, step: Int): List<String> {
    val width = services.maxOfOrNull { it.name.length } ?: 0
    return services.map {
        it.name.padEnd(width) + "  ${it.port} → " + copyPortPlan(it.port, slots, step)
    }
}

/**
 * Whether [cmd] names [port] on its own, not as part of a longer number or a `$` variable.
 * `${PORT:-3000}` falls back to 3000 only when PORT is unset, and lpm sets PORT and
 * LPM_PORT_* whenever the switch is on.
 */
fun namesPort(cmd: String, port: Int): Boolean =
    Regex("(^|[^0-9$])$port([^0-9]|$)").containsMatchIn(cmd.replace(LPM_PORT_DEFAULT, ""))

private val LPM_PORT_DEFAULT = Regex("""\$\{(PORT|LPM_PORT_\w+):?-[^}]*\}""")
