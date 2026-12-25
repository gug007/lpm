package cx.lpm.mobile.feature.automations.editor

import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.automations.format.AGENT_LABELS
import cx.lpm.mobile.feature.automations.format.AutomationMachines

/**
 * What the editor knows about where an automation runs (iOS `AutomationRunFacts`).
 * Null is "not known", which never counts against the job.
 */
data class JobRunFacts(
    /** The agent a run with none picked uses. */
    val defaultAgent: String? = null,
    /** The actions of the one project it runs in. */
    val actions: List<Action>? = null,
    /** It still has to name the one project its action belongs to. */
    val needsProject: Boolean = false
)

fun agentLabel(id: String): String = AGENT_LABELS[id] ?: id

/**
 * The default agent where the automation runs. The phone hears only the paired Mac's,
 * so one that runs on another computer has none known.
 */
fun defaultAgentFor(here: String?, machines: List<String>, hereId: String?): String? =
    here.takeIf { AutomationMachines.listed(machines).all { it == hereId } }

/**
 * A project's actions; null while the phone can't tell: it isn't listed, or a config
 * they come from doesn't load.
 */
fun knownActions(project: Project?): List<Action>? =
    project?.takeIf { it.configError == null && it.repoConfigError?.actions != false }?.actions

fun findAction(name: String, actions: List<Action>): Action? = actions.firstNotNullOfOrNull {
    if (it.name == name) it else findAction(name, it.children)
}

/** The projects holding every word of [query]. */
fun matchingProjects(projects: List<EditorChoice>, query: String): List<EditorChoice> {
    val words = query.split(Regex("\\s+")).filter { it.isNotEmpty() }
    return projects.filter { p -> words.all { p.label.contains(it, ignoreCase = true) } }
}

/**
 * The agent a read-only prompt would run with full access anyway. The Mac refuses the
 * pair.
 */
fun JobEditorDraft.agentIgnoringReadOnly(defaultAgent: String?): String? {
    if (runMode != RunMode.Prompt || !readOnly) return null
    return agent.ifEmpty { defaultAgent }?.takeIf { it == "opencode" }
}

/** The action it names that its project doesn't have. */
fun JobEditorDraft.missingAction(actions: List<Action>?): String? {
    val name = action.trimmingWhitespace()
    if (runMode != RunMode.Action || name.isEmpty() || actions == null) return null
    return name.takeIf { findAction(it, actions) == null }
}

/**
 * Whether it still runs the action [saved] ran in more than one project, which only the
 * Mac can set.
 */
fun JobEditorDraft.keepsSharedAction(saved: JobEditorDraft?, everyProject: Boolean): Boolean =
    runMode == RunMode.Action && saved?.runMode == RunMode.Action && action == saved.action &&
        targets == saved.targets && (everyProject || targets.size > 1)

/** Why what it runs can't be saved. */
internal fun JobEditorDraft.runProblem(facts: JobRunFacts): String? {
    fun String.isBlankTrimmed() = trimmingWhitespace().isEmpty()
    return when (runMode) {
        RunMode.Action -> "Choose an action to run.".takeIf {
            action.isBlankTrimmed() || missingAction(facts.actions) != null
        }

        RunMode.Cmd -> "Enter a command to run.".takeIf { cmd.isBlankTrimmed() }

        RunMode.Prompt -> if (prompt.isBlankTrimmed()) {
            "Enter a prompt to run."
        } else {
            agentIgnoringReadOnly(facts.defaultAgent)?.let {
                "${agentLabel(it)} can't run read only."
            }
        }
    }
}
