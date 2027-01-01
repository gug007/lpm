package cx.lpm.mobile.core.demo

/**
 * Demo handlers for pausing every automation at once, leaving out one run, going on with
 * a finished run in a terminal, and the mail that starts one (none does).
 */
internal fun DemoServer.registerJobsPauseHandlers() {
    register("pauseJobs") { o ->
        world.jobsPause = DemoWorld.JobsPause(until = o.long("until"))
        push(mapOf("t" to "pauseJobs", "ok" to true))
        push(mapOf("t" to "jobs-changed"))
    }
    register("resumeJobs") {
        world.jobsPause = null
        push(mapOf("t" to "resumeJobs", "ok" to true))
        push(mapOf("t" to "jobs-changed"))
    }
    register("skipJobRun") { o ->
        val project = o.string("project") ?: return@register
        val jobId = o.string("jobId") ?: return@register
        job(project, jobId)?.let { j ->
            val next = j.nextFireAt
            if (o.bool("skip") == false) {
                j.skips = null
            } else if ((j.skips ?: 0) <= nowSeconds()) {
                j.skips = next
            }
            j.nextFireAt = nextFire(j)
        }
        push(jobReply("skipJobRun", project, jobId))
        push(mapOf("t" to "jobs-changed"))
    }
    register("mailPreview") { o ->
        val project = o.string("project").orEmpty()
        push(jobReply("mailPreview", project, o.string("jobId").orEmpty()) + ("mail" to null))
    }
    register("continueJobRun") { o ->
        val project = o.string("project") ?: return@register
        val jobId = o.string("jobId") ?: return@register
        demoOpenTab(mapOf("agent" to "claude"), project)
        push(
            mapOf(
                "t" to "continueJobRun",
                "project" to project,
                "jobId" to jobId,
                "ok" to true
            )
        )
    }
}

/**
 * Runs whose conversation a terminal can go on with: the last word of each one a Claude
 * prompt left.
 */
internal fun demoContinuable(j: DemoWorld.Job): Set<Long> {
    if (j.runKind != "prompt" || j.agent != "claude") return emptySet()
    val answered = j.history.mapNotNull { it.follows }.toSet()
    return j.history.filter { it.session.isNotEmpty() && it.at !in answered }
        .map { it.at }.toSet()
}

/** The folders a job runs in; the home folder is "". */
internal fun DemoWorld.jobTargets(j: DemoWorld.Job): List<String> {
    if (j.source != "global") return listOf(j.project)
    val targets = j.targets ?: projects.filterNot { it.isRemote }.map { it.name }
    return targets.ifEmpty { listOf("") }
}
