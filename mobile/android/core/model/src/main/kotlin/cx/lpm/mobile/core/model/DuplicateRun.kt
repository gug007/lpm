package cx.lpm.mobile.core.model

/**
 * "Run in duplicates" as Send's menu asks for it: the prompt, the files attached to it by
 * their paths on the Mac, how many new copies, and the action and agent of the terminal it
 * was typed for, which the copies run too.
 */
data class DuplicateRun(
    val prompt: String,
    val copies: Int = 1,
    val files: List<String> = emptyList(),
    val action: String = "",
    val agent: String = ""
) {
    /**
     * What is sent for the [prompt] as edited in the sheet: its files go with it, as Send
     * sends them, and a blank one sends nothing.
     */
    fun body(prompt: String): String = if (prompt.isBlank()) "" else promptWithFiles(prompt, files)
}

/** A message as it goes out: [text], then the files attached to it by their paths on the Mac. */
fun promptWithFiles(text: String, files: List<String>): String {
    if (files.isEmpty()) return text
    val paths = files.joinToString(" ")
    if (text.isBlank()) return paths
    return text + (if (text.endsWith(" ") || text.endsWith("\n")) "" else " ") + paths
}

/** The actions a new copy can run. */
val Project.copyActions: List<Action>
    get() = actions.flatMap { it.runnableLeaves }.filter { it.app == null }

/** Every agent the Mac types a copy's prompt for (the desktop's AI_CLI_OPTIONS). */
private val promptAgents = HandoffAgent.ALL.map { it.cli }

/** The agent this action opens, if it opens one. */
private val Action.promptAgent: String?
    get() = if (type == "terminal") agentCli(cmd, promptAgents) else null

/**
 * The first action that opens an agent ready for a prompt, [agent] before any other: it
 * asks nothing and brings no task of its own, which the agent would do first.
 */
private fun Project.agentAction(agent: String): Action? {
    val starts = copyActions.mapNotNull { action ->
        action.promptAgent
            ?.takeIf {
                action.inputs.isEmpty() && !action.startsOwnTask(it) && takesPrompt(action.cmd, it)
            }
            ?.let { action to it }
    }
    return (starts.firstOrNull { it.second == agent } ?: starts.firstOrNull())?.first
}

/**
 * The copies run what [run]'s terminal does: the action it was started from while [project]
 * has it, else an action that opens an agent, else its agent's own command.
 */
fun DuplicateOptions.matching(run: DuplicateRun, project: Project): DuplicateOptions {
    val own = project.copyActions.firstOrNull { run.action.isNotEmpty() && it.name == run.action }
    val action = own ?: project.agentAction(run.agent)
        ?: return copy(runMode = RunMode.Command, command = run.agent)
    return copy(runMode = RunMode.Action, actionName = action.name)
}

/** The command the copies run when it opens an agent, the only thing a prompt is sent to. */
private fun DuplicateOptions.agentCommand(project: Project): Pair<String, String>? =
    when (runMode) {
        RunMode.None -> null

        RunMode.Action -> project.copyActions.firstOrNull { it.name == actionName }
            ?.let { action -> action.promptAgent?.let { action.cmd to it } }

        RunMode.Command -> agentCli(command, promptAgents)?.let { command to it }
    }

/** The agent the copies start, as it's called; null when they run something else. */
fun DuplicateOptions.agentName(project: Project): String? =
    agentCommand(project)?.let { (_, agent) -> AIRetry.agentName(agent) }

/** Whether what the copies run opens an agent that can be handed a prompt. */
fun DuplicateOptions.agentTakesPrompt(project: Project): Boolean =
    agentCommand(project)?.let { (cmd, agent) -> takesPrompt(cmd, agent) } ?: false

/** These options as the Mac gets them: a prompt nothing would take stays on the phone. */
fun DuplicateOptions.sent(project: Project): DuplicateOptions =
    if (agentTakesPrompt(project)) this else copy(prompt = "", promptEach = false)

/**
 * Whether the copies get the prompt: from the agent they open, or from [run]'s own when the
 * prompt can't take the place of the task theirs starts on.
 */
fun DuplicateOptions.promptsCopies(run: DuplicateRun, project: Project): Boolean =
    agentTakesPrompt(project) || (agentCommand(project) != null && run.agent.isNotEmpty())

/** [run]'s agent when it starts in place of what is picked, which can't be handed the prompt. */
fun DuplicateOptions.standIn(run: DuplicateRun, project: Project): String? = run.agent.takeIf {
    run.body(prompt).isNotEmpty() && promptsCopies(run, project) && !agentTakesPrompt(project)
}

/**
 * These options as the copies get them: the prompt with [run]'s files, unless nothing they
 * run would take it. An agent that can't be handed one makes way for [run]'s.
 */
fun DuplicateOptions.forCopies(run: DuplicateRun, project: Project): DuplicateOptions {
    val copies = copy(prompt = if (promptsCopies(run, project)) run.body(prompt) else "")
    val agent = standIn(run, project) ?: return copies
    return copies.copy(runMode = RunMode.Command, command = agent)
}
