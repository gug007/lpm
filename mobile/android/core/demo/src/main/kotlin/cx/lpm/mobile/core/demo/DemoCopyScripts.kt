package cx.lpm.mobile.core.demo

/*
 * The scripts a project's copies run, kept with the original as its YAML would hold
 * them (copy_scripts.rs). The sample repos bring none of their own, and the demo Mac
 * runs neither: it only remembers them.
 */
internal fun DemoServer.registerCopyScriptsHandlers() {
    for (type in listOf("copyScripts", "setCopyScripts", "allowCopyScripts")) {
        register(type) { o ->
            val project = o.string("project") ?: ""
            val original = world.projectIndex(world.originalName(project))
                ?.let { world.projects[it] }
            if (original == null) {
                push(
                    mapOf(
                        "t" to type,
                        "project" to project,
                        "ok" to false,
                        "error" to "That project isn't available."
                    )
                )
                return@register
            }
            if (type == "setCopyScripts") {
                original.copySetup = o.string("setup").orEmpty().trim()
                original.copyCleanup = o.string("cleanup").orEmpty().trim()
            }
            push(
                mapOf(
                    "t" to type,
                    "project" to project,
                    "ok" to true,
                    "scripts" to mapOf(
                        "setup" to script(original.copySetup),
                        "cleanup" to script(original.copyCleanup)
                    )
                )
            )
        }
    }
}

private fun script(command: String): Map<String, Any?> =
    mapOf("command" to command, "repo" to "", "held" to false)
