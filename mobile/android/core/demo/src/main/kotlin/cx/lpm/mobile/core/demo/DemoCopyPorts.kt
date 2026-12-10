package cx.lpm.mobile.core.demo

/*
 * Each copy on its own ports, as the Mac moves them (copyports.rs): when an original
 * sets `copyPorts`, every copy runs its services on the original's ports moved up by
 * its `copySlot` times the step (iOS DemoCopyPorts.swift).
 */

internal data class PortShift(val step: Int, val offset: Int)

/** The step and how far [p]'s ports move; null while copies share the original's ports. */
internal fun DemoWorld.portShift(p: DemoWorld.Project): PortShift? {
    val original = if (p.parentName.isEmpty()) p else project(p.parentName)
    val step = original?.copyPorts ?: return null
    return PortShift(step, if (p.parentName.isEmpty()) 0 else (p.copySlot ?: 0) * step)
}

/** A port as [p] runs it. One that would pass 65535 stays where it is. */
internal fun DemoWorld.movedPort(port: Int, p: DemoWorld.Project): Int {
    val moved = port + (portShift(p)?.offset ?: 0)
    return if (port <= 0 || moved > 65535) port else moved
}

/** The lowest slot no copy of [original] holds, so numbers stay small as copies come and go. */
internal fun DemoWorld.freeCopySlot(original: String): Int {
    val taken = projects.filter { it.parentName == original }.mapNotNull { it.copySlot }.toSet()
    return generateSequence(1) { it + 1 }.first { it !in taken }
}

internal fun DemoServer.registerCopyPortsHandlers() {
    register("setCopyPorts") { o ->
        val project = o.string("project") ?: ""
        val original = world.originalName(project)
        val idx = world.projectIndex(original)
        if (idx == null) {
            push(
                mapOf(
                    "t" to "setCopyPorts",
                    "project" to project,
                    "ok" to false,
                    "error" to "That project isn't available."
                )
            )
            return@register
        }
        val step = o.int("step")
        if (step != null && step !in 1 until 65535) {
            push(
                mapOf(
                    "t" to "setCopyPorts",
                    "project" to project,
                    "ok" to false,
                    "error" to "$step can't be a step between copies' ports"
                )
            )
            return@register
        }
        val changed = world.projects[idx].copyPorts != step
        world.projects[idx].copyPorts = step
        // Copies made before get a slot, in the order they were made.
        if (step != null) {
            for (copy in world.projects) {
                if (copy.parentName == original && copy.copySlot == null) {
                    copy.copySlot = world.freeCopySlot(original)
                }
            }
        }
        push(mapOf("t" to "setCopyPorts", "project" to project, "ok" to true))
        if (changed) pushAfter(0.1) { mapOf("t" to "projects-changed") }
    }
}
