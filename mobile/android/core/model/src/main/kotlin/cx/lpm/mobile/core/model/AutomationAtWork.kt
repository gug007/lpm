package cx.lpm.mobile.core.model

/**
 * An automation at work in a project, as the projects list shows it under the project's
 * agents.
 */
data class AutomationAtWork(
    val jobId: String,
    val name: String,
    /** The project the run is the automation's own in, which its page and Stop go by. */
    val project: String,
    val needsYou: Boolean,
    /** Unix seconds: when the run began, or when it asked. */
    val since: Long?,
    val running: Boolean,
    val stopping: Boolean
) {
    val stateLabel: String
        get() = when {
            needsYou -> AUTOMATION_WAITING_LABEL
            stopping -> "Stopping…"
            else -> "Running"
        }
}

/**
 * Every automation running or waiting for an answer, by the project it works in, the ones
 * that need you first. A run in a copy of its project shows under the copy once [listed]
 * has it.
 */
fun automationsAtWork(
    jobs: List<AutomationJob>,
    listed: Set<String>
): Map<String, List<AutomationAtWork>> {
    val places = mutableMapOf<String, MutableList<AutomationAtWork>>()
    for (job in jobs) {
        val alone = job.runTargets.size == 1
        for (project in job.runTargets.filter { it.isNotEmpty() }) {
            val here = if (job.liveRuns == null && !alone) null else job.runHere(project)
            val ask = job.asks.firstOrNull {
                it.project == project || (it.project.isEmpty() && alone)
            }
            val running = here?.running == true
            if (!running && ask == null) continue
            val copy = here?.run?.runningIn.orEmpty()
            places.getOrPut(if (copy in listed) copy else project) { mutableListOf() } +=
                AutomationAtWork(
                    jobId = job.id,
                    name = job.displayName,
                    project = project,
                    needsYou = ask != null,
                    since = ask?.askedAt ?: here?.since,
                    running = running,
                    stopping = here?.stopping == true
                )
        }
    }
    return places.mapValues { (_, lines) ->
        lines.sortedWith(compareBy({ !it.needsYou }, { it.since ?: 0 }))
    }
}
