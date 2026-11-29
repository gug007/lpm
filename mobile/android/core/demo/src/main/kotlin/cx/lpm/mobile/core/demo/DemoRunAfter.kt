package cx.lpm.mobile.core.demo

/*
 * Demo Run after (iOS `DemoRunAfter`): the waits kept as the Mac keeps them (one per
 * action, a new one taking the old one's place), and what an action can wait for, made
 * from the seed: CI on the project's branch, its agents at work, its other actions
 * running in the background. The demo Mac doesn't watch, so a wait stands until it's
 * ended.
 */

private val runAfterKinds = setOf("ciPassed", "agentFinished", "actionFinished")

internal fun DemoServer.registerRunAfterHandlers() {
    register("runAfterList") { pushRunAfter() }
    register("runAfterOptions") { o ->
        val project = o.string("project").orEmpty()
        val action = o.string("action").orEmpty()
        pushAfter(0.4) {
            mapOf(
                "t" to "runAfterOptions",
                "ok" to true,
                "project" to project,
                "action" to action,
                "options" to runAfterOptions(project, action)
            )
        }
    }
    register("runAfterArm") { o ->
        val project = o.string("project").orEmpty()
        val error = armRunAfter(o)
        val reply = mutableMapOf<String, Any?>(
            "t" to "runAfterArm",
            "ok" to (error == null),
            "project" to project
        )
        if (error != null) reply["error"] = error
        pushAfter(0.2, reply)
        if (error == null) pushRunAfter()
    }
    register("runAfterCancel") { o ->
        val project = o.string("project").orEmpty()
        val action = o.string("action").orEmpty()
        val before = world.runAfterWaits.size
        world.runAfterWaits.removeAll { sameWait(it, project, action) }
        if (world.runAfterWaits.size != before) pushRunAfter()
        pushAfter(0.2, mapOf("t" to "runAfterCancel", "ok" to true, "project" to project))
    }
}

private fun sameWait(wait: Dict, project: String, action: String): Boolean =
    wait.string("project") == project && wait.string("action") == action

private fun DemoServer.pushRunAfter() {
    pushAfter(0.2) { mapOf("t" to "runAfter", "waits" to world.runAfterWaits.toList()) }
}

private fun DemoServer.armRunAfter(o: Dict): String? {
    val project = o.string("project").orEmpty()
    val action = o.string("action").orEmpty()
    val target = o.string("target").orEmpty()
    val on = o.string("on").orEmpty()
    if (project.isEmpty() || action.isEmpty() || target.isEmpty()) return "Nothing to wait for."
    if (on !in runAfterKinds) return "\"$on\" isn't something lpm can wait for."
    val armedAt = o.long("armedAt") ?: 0
    val wait = mapOf(
        "project" to project,
        "action" to action,
        "actionLabel" to o.string("actionLabel").orEmpty(),
        "on" to on,
        "target" to target,
        "label" to o.string("label").orEmpty(),
        "chip" to o.string("chip").orEmpty(),
        "now" to o.string("now").orEmpty(),
        "inputValues" to (o["inputValues"].asStringMap() ?: emptyMap()),
        "armedAt" to if (armedAt > 0) armedAt else (nowInterval() * 1000).toLong(),
        "state" to null
    )
    val at = world.runAfterWaits.indexOfFirst { sameWait(it, project, action) }
    if (at >= 0) world.runAfterWaits[at] = wait else world.runAfterWaits.add(wait)
    return null
}

private fun DemoServer.runAfterOptions(project: String, action: String): List<Dict> =
    listOfNotNull(ciRunAfterOption(project)) + agentRunAfterOptions(project) +
        actionRunAfterOptions(project, action)

private fun DemoServer.ciRunAfterOption(project: String): Dict? {
    val branch = world.git[project]?.branch.orEmpty()
    val reply = demoChecksReply(project)
    val source = reply["pr"].asDict() ?: reply["commit"].asDict()
    val checks = source?.dicts("checks")
    if (branch.isEmpty() || checks == null) return null
    fun count(state: String) = checks.count { it.string("state") == state }
    val failed = count("fail")
    val pending = count("pending")
    val passed = count("pass")
    val now = when {
        failed == 0 && pending == 0 && passed == 0 -> return null
        failed == 0 && pending == 0 -> "passed"
        failed == 0 -> "$pending running"
        else -> "$failed failed"
    }
    return mapOf(
        "on" to "ciPassed",
        "target" to branch,
        "label" to "CI passes on $branch",
        "chip" to "after CI",
        "now" to now,
        "disabled" to (failed == 0 && pending == 0)
    )
}

private fun DemoServer.agentRunAfterOptions(project: String): List<Dict> {
    val seen = mutableSetOf<String>()
    val out = mutableListOf<Dict>()
    for (entry in world.project(project)?.status.orEmpty()) {
        val busy = entry.value == "Running" || entry.value == "Waiting"
        if (!busy || entry.paneID.isEmpty() || entry.paneID in seen) continue
        seen += entry.paneID
        val short = agentShort(entry.key)
        val title = world.terminals[project]?.firstOrNull { it.id == entry.paneID }?.label.orEmpty()
            .trim { it == '\t' || Character.getType(it).toByte() == Character.SPACE_SEPARATOR }
        val named = title.isNotEmpty() && title != short && !title.startsWith("$short ")
        out += mapOf(
            "on" to "agentFinished",
            "target" to entry.paneID,
            "label" to if (named) "$short finishes in $title" else "$short finishes",
            "chip" to "after $short",
            "now" to if (entry.value == "Running") "working" else "needs you"
        )
    }
    return out
}

private val agentShortNames = listOf(
    "claude_code_" to "Claude",
    "codex_" to "Codex",
    "gemini_" to "Gemini",
    "cursor_" to "Cursor",
    "opencode_" to "OpenCode",
    "omp_" to "omp"
)

private fun agentShort(key: String): String =
    agentShortNames.firstOrNull { key.startsWith(it.first) }?.second ?: "Agent"

private fun DemoServer.actionRunAfterOptions(project: String, action: String): List<Dict> {
    val now = nowInterval()
    return world.backgroundRuns
        .filter {
            it.project == project && it.action != action && it.cancelledAt == null &&
                now - it.startedRef < it.duration
        }
        .sortedByDescending { it.startedAt }
        .map { run ->
            mapOf(
                "on" to "actionFinished",
                "target" to run.runId,
                "action" to run.action,
                "label" to "${run.action} finishes",
                "chip" to "after ${run.action}",
                "now" to "running"
            )
        }
}
