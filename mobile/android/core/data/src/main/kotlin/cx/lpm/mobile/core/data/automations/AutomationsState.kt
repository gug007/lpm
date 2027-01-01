package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationLiveOutput
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationMailAnswer
import cx.lpm.mobile.core.model.AutomationsPause
import cx.lpm.mobile.core.model.pauseNow
import cx.lpm.mobile.core.model.startsByItself
import kotlinx.serialization.json.JsonObject

/**
 * Everything the automations screens read (iOS `AppModel.automation*` and `job*`).
 * Per-job maps are keyed by [automationKey]: a shared job keeps its runs per project.
 */
data class AutomationsState(
    val jobs: List<AutomationJob> = emptyList(),
    /** This Mac and the computers paired with it: what the editor offers to run on. */
    val machines: List<AutomationMachine> = emptyList(),
    /** The agent an automation that names none runs with there; null from an older Mac. */
    val defaultAgent: String? = null,
    /** The agents an automation could name that this Mac doesn't have. */
    val missingAgents: List<String> = emptyList(),
    /** False until the first list arrives. */
    val loaded: Boolean = false,
    /** The last request the Mac refused ("Couldn't update automation"). */
    val error: String? = null,
    val history: Map<String, List<AutomationHistoryEntry>> = emptyMap(),
    val historyLoading: Set<String> = emptySet(),
    /** How often each history has been read, which tells a read after a run from one before. */
    val historyReads: Map<String, Int> = emptyMap(),
    val liveOutput: Map<String, AutomationLiveOutput> = emptyMap(),
    /** What recent mail would have started each one an email starts. */
    val mail: Map<String, AutomationMailAnswer> = emptyMap(),
    /** Run, stop, enable or a follow-up sent and not answered yet. */
    val pending: Set<String> = emptySet(),
    val followupError: Map<String, String> = emptyMap(),
    /** Why the last answer to a job's question didn't go through, shown on the question. */
    val askError: Map<String, String> = emptyMap(),
    /** The raw YAML body fetched to seed the editor, and which job it's loading for. */
    val jobConfigBody: JsonObject? = null,
    val jobConfigError: String? = null,
    val jobConfigLoadingKey: String? = null,
    /** A save or delete is out (the Save spinner); a reply bumps [mutationDoneToken]. */
    val mutationInFlight: Boolean = false,
    val mutationError: String? = null,
    val mutationDoneToken: Int = 0,
    /** The automation being made here, until the Mac has saved it. */
    val creating: AutomationCreated? = null,
    /** The automation just made here, offered to run now. */
    val created: AutomationCreated? = null,
    /** One is being removed from the list, whose failure isn't an open editor's. */
    val removing: Boolean = false,
    /** The Mac pauses every automation at once. */
    val canPause: Boolean = false,
    /** The Mac leaves out one run of an automation. */
    val canSkip: Boolean = false,
    /** A pause or resume of them all is out. */
    val pausing: Boolean = false
) {
    /** The pause every automation is under, if there is one. */
    fun pause(nowSecs: Long): AutomationsPause? = jobs.firstNotNullOfOrNull { it.pauseNow(nowSecs) }

    /** Something would start by itself, so there is something to pause. */
    fun pausable(nowSecs: Long): Boolean =
        canPause && pause(nowSecs) == null && jobs.any { it.startsByItself }

    /** Automations with runs nobody has read yet, the count the Automations tab carries. */
    val unread: Int get() = jobs.count { it.unread > 0 }

    /** One project's automations with new runs, under its menu's "Automations". */
    fun unread(project: String): Int = jobs.count { it.unread > 0 && project in it.runTargets }
}

/** An automation just made here, named until the list has it. */
data class AutomationCreated(val id: String, val name: String)

/** How the per-job maps address one job's runs in one project ("" is a standalone job's). */
fun automationKey(project: String, jobId: String): String = project + "\n" + jobId
