package cx.lpm.mobile.feature.automations.editor

import cx.lpm.mobile.feature.automations.format.AutomationMachines

internal const val PICK_A_DAY = "Pick at least one day."

/** "On certain days" with none ticked yet. */
val JobEditorDraft.missesDays: Boolean
    get() = keptSchedule == null && scheduleMode == ScheduleMode.Time && weekly && days.isEmpty()

/** The agent its prompt would run with, when that one is among the [missing]. */
fun JobEditorDraft.missingAgent(missing: List<String>, defaultAgent: String?): String? {
    if (runMode != RunMode.Prompt) return null
    return agent.ifEmpty { defaultAgent }?.takeIf { it in missing }
}

/**
 * The agents not installed where it runs: the phone hears only the paired Mac's, so one
 * that runs on another computer has none known.
 */
fun missingAgentsFor(here: List<String>, machines: List<String>, hereId: String?): List<String> =
    if (AutomationMachines.listed(machines).all { it == hereId }) here else emptyList()

/** Under a prompt whose agent isn't where it runs, as the desktop says it. */
fun missingAgentNote(agent: String, computer: String?): String =
    "${agentLabel(agent)} isn't installed on ${computer ?: "your computer"}, " +
        "so its runs can't start."

/**
 * Why it can't run in every project; null when it can, or already does. [on] and [tracker]
 * are the event's, for a schedule kept from the Mac.
 */
fun JobEditorDraft.everyProjectProblem(on: String, tracker: String): String? = when {
    everyProject -> null

    runMode == RunMode.Action -> "An action belongs to one project"

    keptSchedule?.get("on") == null -> null

    on == "mailReceived" -> "An email starts one run, not one in each project"

    on.startsWith("issue") && tracker == "linear" ->
        "A Linear issue starts one run, not one in each project"

    else -> null
}

/** "Fix CI copy", then "Fix CI copy 2" when there is one already. */
fun automationCopyName(name: String, taken: Collection<String>): String {
    val copy = "$name copy"
    if (copy !in taken) return copy
    var n = 2
    while ("$copy $n" in taken) n++
    return "$copy $n"
}
