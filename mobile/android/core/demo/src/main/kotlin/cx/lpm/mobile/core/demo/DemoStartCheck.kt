package cx.lpm.mobile.core.demo

private const val ENV = "env:.env"

/**
 * Demo Mode's blog was cloned a moment ago: its packages and its .env are missing until
 * they're sorted out. Every other project has all it needs (iOS `DemoStartCheck.swift`).
 */
internal fun DemoServer.registerStartCheckHandlers() {
    register("startCheck") { o ->
        val project = o.string("project") ?: return@register
        val service = o.string("service").orEmpty()
        push(
            mapOf(
                "t" to "startCheck",
                "project" to project,
                "profile" to o.string("profile").orEmpty(),
                "service" to service,
                "items" to if (service.isEmpty()) world.missing(project) else emptyList()
            )
        )
    }
    register("startFix") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        val reply = mutableMapOf<String, Any?>(
            "t" to "startFix",
            "project" to project,
            "profile" to o.string("profile").orEmpty(),
            "id" to id,
            "ok" to true
        )
        if (id == ENV) {
            world.startMissing -= id
            world.fileEdits["$project\n.env"] = "SITE_URL=http://localhost:4321\nCMS_TOKEN=\n"
            reply["open"] = ".env"
        } else {
            world.startFixing += id
            demoOpenTab(mapOf("typed" to "npm install"), project)
            push(world.terminalsPayload(project))
            after(4.0) { world.startMissing -= id }
        }
        reply["items"] = world.missing(project)
        push(reply)
    }
}

private fun DemoWorld.missing(project: String): List<Dict> {
    if (project != "blog") return emptyList()
    return startMissing.map { id ->
        if (id == ENV) {
            mapOf(
                "id" to id,
                "kind" to "env",
                "title" to "There's no .env file",
                "detail" to ".env.example is there to copy. Fill in your own values after.",
                "action" to "Create .env",
                "started" to false
            )
        } else {
            mapOf(
                "id" to id,
                "kind" to "packages",
                "title" to "Packages aren't installed",
                "detail" to "dev needs them to run.",
                "action" to "Install",
                "command" to "npm install",
                "started" to (id in startFixing)
            )
        }
    }
}
