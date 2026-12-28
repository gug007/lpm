package cx.lpm.mobile.core.demo

private val setupLines = listOf(
    "Creating database shop_copy…",
    "Running 14 migrations",
    "Seeding 3 users, 40 orders",
    "Done."
)

/**
 * Demo Mode's copies being set up, and merging one into the project it was made from. The
 * demo Mac runs no script: it prints what one would and is through a little later.
 */
internal fun DemoServer.registerCopyWorkHandlers() {
    register("copySetupOutput") { o ->
        val project = o.string("project") ?: return@register
        val output = world.setupOutput[project].orEmpty()
            .takeIf { world.project(project)?.setup != null }
        push(copyWorkReply("copySetupOutput", project) + ("output" to output))
    }
    register("stopCopySetup") { o ->
        val project = o.string("project") ?: return@register
        push(copyWorkReply("stopCopySetup", project))
        endSetup(project)
    }
    register("copyMerge") { o ->
        val project = o.string("project") ?: return@register
        val merge = world.copyMerge(project) ?: return@register
        push(copyWorkReply("copyMerge", project) + ("merge" to merge))
    }
    register("copyMergeInto") { o ->
        val project = o.string("project") ?: return@register
        val merge = world.copyMerge(project) ?: return@register
        world.git[world.project(project)?.parentName]?.let { it.ahead += merge.int("commits") ?: 0 }
        world.copyMerged[project] = world.git[project]?.ahead ?: 0
        pushAfter(0.6, copyWorkReply("copyMergeInto", project))
    }
}

private fun copyWorkReply(type: String, project: String): Dict =
    mapOf("t" to type, "project" to project, "ok" to true)

/** Runs the original's setup script in a new copy, if it has one. */
internal fun DemoServer.demoSetUp(copy: String) {
    val project = world.project(copy) ?: return
    val command = world.project(world.originalName(copy))?.copySetup.orEmpty()
    if (command.isEmpty()) return
    project.setup = mapOf("command" to command, "startedAt" to nowMillis())
    world.setupOutput[copy] = "$ $command"
    setupLines.forEachIndexed { i, line ->
        pushAfter(3.0 * (i + 1)) {
            if (world.project(copy)?.setup == null) return@pushAfter null
            world.setupOutput[copy] = "${world.setupOutput[copy].orEmpty()}\n$line"
            mapOf("t" to "copySetupMore", "project" to copy)
        }
    }
    after(15.0) { endSetup(copy) }
}

private fun DemoServer.endSetup(copy: String) {
    val project = world.project(copy)?.takeIf { it.setup != null } ?: return
    project.setup = null
    world.setupOutput.remove(copy)
    push(mapOf("t" to "projects-changed"))
}

/** The commits a copy has that the project it was made from doesn't. */
internal fun DemoWorld.commitsOnlyIn(copy: DemoWorld.Project, repo: DemoWorld.GitRepo): Int {
    val there = git[copy.parentName]?.takeIf { it.branch == repo.branch }?.ahead ?: 0
    return maxOf(0, repo.ahead - maxOf(there, copyMerged[copy.name] ?: 0))
}

private fun DemoWorld.copyMerge(name: String): Dict? {
    val copy = project(name)?.takeIf { it.parentName.isNotEmpty() } ?: return null
    val repo = git[name]?.takeIf { it.isRepo } ?: return null
    val original = git[copy.parentName] ?: return null
    return mapOf(
        "into" to original.branch,
        "commits" to commitsOnlyIn(copy, repo),
        "uncommitted" to repo.files.size,
        "open" to (original.merge != null)
    )
}
