package cx.lpm.mobile.core.model

/**
 * Whether now is a good time to update the Mac (iOS `UpdateVerdict`). `Calm`: nothing
 * running; `Safe`: only work that carries on through the restart.
 */
enum class UpdateVerdict { Calm, Safe, Waits, Stops }

/** The worst first: what would stop, then what the update would wait for. */
val RestartImpact.verdict: UpdateVerdict
    get() = when {
        stops.isNotEmpty() -> UpdateVerdict.Stops
        waits.isNotEmpty() -> UpdateVerdict.Waits
        keeps > 0 -> UpdateVerdict.Safe
        else -> UpdateVerdict.Calm
    }

/**
 * Whether Update When Done has anything to wait for: agents finish their turns and
 * actions end, but an editor or ssh session never does.
 */
val RestartImpact.canWait: Boolean get() = waits.isNotEmpty() || stops.any { it.agents > 0 }

/** The line under the update offer; empty when nothing is running. */
val RestartImpact.line: String
    get() = when (verdict) {
        UpdateVerdict.Stops -> "$stoppedWork would stop · $whereStops"
        UpdateVerdict.Waits -> "Waits for $waitedActions · then installs"
        UpdateVerdict.Safe -> "Safe now · ${agentsKeepRunning(keeps)}"
        UpdateVerdict.Calm -> ""
    }

val RestartImpact.reviewTitle: String
    get() = if (stops.isNotEmpty()) {
        "Updating now stops $stoppedWork"
    } else {
        "$waitedActions ${if (waits.size == 1) "is" else "are"} still running"
    }

/** The review's text, its parts apart; [list] joins names as the locale does ("a, b and c"). */
fun RestartImpact.reviewMessage(mac: String, list: (List<String>) -> String): String {
    val parts = mutableListOf<String>()
    if (stops.isNotEmpty()) {
        val places = list(stops.map { "${it.name} (${it.detail})" })
        val why = if (hosting) {
            "They were opened before “Keep agents running when lpm quits” was on; " +
                "new terminals keep running."
        } else {
            "“Keep agents running when lpm quits” is off in Settings › Agents on $mac."
        }
        parts += "lpm restarts on $mac, and these terminals don't keep running through it: " +
            "$places. Agents there stop mid-task, and other programs end. $why"
    }
    if (waits.size == 1) {
        parts += "${waits[0].action} runs inside lpm, so the restart stops it."
    } else if (waits.isNotEmpty()) {
        parts += "${list(waitedLabels)} run inside lpm, so the restart stops them."
    }
    parts += keptLine
    return parts.joinToString("\n\n")
}

val RestartImpact.keptLine: String
    get() = if (keeps == 0) {
        "Services keep running through the restart."
    } else {
        "${agentsKeepRunning(keeps)} through the restart, and so do services."
    }

/** Each action by the name its button shows, where the project has it. */
fun RestartImpact.labeled(projects: List<Project>): RestartImpact {
    if (waits.isEmpty()) return this
    return copy(
        waits = waits.map { wait ->
            val action = projects.firstOrNull { it.name == wait.project }
                ?.actions?.flatMap { it.runnableLeaves }?.firstOrNull { it.name == wait.action }
            if (action == null) wait else wait.copy(action = action.shortName)
        }
    )
}

/** "1 agent", "2 terminals", "1 agent and 1 terminal". */
val RestartImpact.stoppedWork: String
    get() = work(stops.sumOf { it.agents }, stops.sumOf { it.terminals }, " and ")

/** "1 agent", "2 terminals", "1 agent, 1 terminal". */
val RestartImpact.Stop.detail: String get() = work(agents, terminals, ", ")

private val RestartImpact.whereStops: String
    get() {
        val names = stops.map { it.name }.distinct()
        return if (names.size == 1) names[0] else "${names.size} projects"
    }

private val RestartImpact.waitedActions: String
    get() = if (waits.size == 1) waits[0].action else counted(waits.size, "action")

/** The same action running in two projects (a project and its copy) says which is which. */
private val RestartImpact.waitedLabels: List<String>
    get() {
        val clash = waits.map { it.action }.toSet().size < waits.size
        return waits.map { if (clash) "${it.action} in ${it.name}" else it.action }
    }

val ScheduledUpdate.waitingLine: String
    get() = if (waiting.isEmpty()) "Starting soon" else "Waiting for $waiting"

/** "3 agents kept running · 1 agent stopped mid-task"; empty when nothing ran. */
val LandedUpdate.Outcome.summary: String
    get() = listOfNotNull(
        if (kept > 0) "${counted(kept, "agent")} kept running" else null,
        if (stopped > 0) "${counted(stopped, "agent")} stopped mid-task" else null,
        if (ended > 0) "${counted(ended, "terminal")} ended" else null,
        if (actions > 0) "${counted(actions, "action")} stopped" else null
    ).joinToString(" · ")

private fun work(agents: Int, terminals: Int, separator: String): String = listOfNotNull(
    if (agents > 0) counted(agents, "agent") else null,
    if (terminals > 0) counted(terminals, "terminal") else null
).joinToString(separator)

/** "1 agent keeps running", "3 agents keep running". */
private fun agentsKeepRunning(count: Int): String =
    "${counted(count, "agent")} ${if (count == 1) "keeps" else "keep"} running"

private fun counted(count: Int, noun: String): String =
    "$count ${if (count == 1) noun else noun + "s"}"
