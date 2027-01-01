package cx.lpm.mobile.feature.automations.list

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.canRunNow
import cx.lpm.mobile.core.model.hasOnOffSwitch
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationMachines
import cx.lpm.mobile.feature.automations.format.AutomationNextRun
import cx.lpm.mobile.feature.automations.format.AutomationRowAction
import cx.lpm.mobile.feature.automations.format.AutomationRowChip
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.format.NOT_PRESSING
import cx.lpm.mobile.feature.automations.format.automationCreatedText
import cx.lpm.mobile.feature.automations.format.automationFailed
import cx.lpm.mobile.feature.automations.format.automationNeedsAnswer
import cx.lpm.mobile.feature.automations.format.automationOnHold
import cx.lpm.mobile.feature.automations.format.automationPressing
import cx.lpm.mobile.feature.automations.format.automationRowAction
import cx.lpm.mobile.feature.automations.format.automationRowChip
import cx.lpm.mobile.feature.automations.format.automationRowHold
import cx.lpm.mobile.feature.automations.format.automationRowStatusText
import cx.lpm.mobile.feature.automations.format.automationScopeLabel
import cx.lpm.mobile.feature.automations.format.automationStatusTone
import cx.lpm.mobile.feature.automations.format.automationsSortedForList
import cx.lpm.mobile.feature.automations.format.isPaused
import cx.lpm.mobile.feature.automations.format.untilText

/** One automation's row: what it is, where it runs, and the line under its name. */
@Immutable
data class AutomationRowUi(
    val job: AutomationJob,
    /**
     * The projects it runs in, in a tag, then the computers; empty when the page's
     * project says it already and there's no other computer to name.
     */
    val scope: String,
    val status: String,
    val statusTone: AutomationTone,
    /** The button the row waits on you for: Answer, Fix or Retry. */
    val action: AutomationRowAction? = null,
    /** What the row needs from you, ahead of its line: a question, a failure. */
    val chip: AutomationRowChip? = null,
    /** What its next run waits for, in place of when it is. */
    val hold: String? = null,
    /** What Skip next run is about; null where no run comes by itself. */
    val skip: AutomationSkipUi? = null
) {
    val unread: Boolean get() = job.unread > 0
    val off: Boolean get() = job.valid && !job.enabled
    val emoji: String get() = job.emoji.ifEmpty { "⏱️" }
}

/** One run left out from the row's menu, or [skipped] already and put back. */
@Immutable
data class AutomationSkipUi(
    /** "Tomorrow 02:00". */
    val time: String,
    val skipped: Boolean
)

/** The automation just made here, offered to run now. */
@Immutable
data class AutomationCreatedUi(
    val id: String,
    val name: String,
    /** "Created. First run today at 9:00 AM." */
    val text: String,
    val canRun: Boolean
)

@Immutable
data class AutomationsUiState(
    val loaded: Boolean = false,
    /** A project's own Automations page, or null for every job. */
    val project: String? = null,
    /** The ones waiting on you: a question to answer, then a setup that can't run. */
    val pressing: List<AutomationRowUi> = emptyList(),
    /** Then everything unread, newest activity first inside each part. */
    val unread: List<AutomationRowUi> = emptyList(),
    val read: List<AutomationRowUi> = emptyList(),
    /** How many rows each filter keeps, counted before [filter] narrows the list. */
    val allCount: Int = 0,
    val needsCount: Int = 0,
    val failedCount: Int = 0,
    /** The filter the list shows: All when the picked one has nothing left in it. */
    val filter: AutomationListFilter = AutomationListFilter.All,
    /** Unread jobs [filter] hides: "Mark all read" still shows for them and reads them. */
    val hiddenUnread: List<AutomationJob> = emptyList(),
    /**
     * Every automation is paused, until when it is known ("until 11:12"), or "". Null while
     * they aren't, and on a project's page.
     */
    val pausedUntil: String? = null,
    /** Pause all has something to pause. */
    val pausable: Boolean = false,
    /** A pause or resume is out. */
    val pausing: Boolean = false,
    val created: AutomationCreatedUi? = null,
    val error: String? = null
) {
    val isEmpty: Boolean get() = pressing.isEmpty() && unread.isEmpty() && read.isEmpty()
    val anyUnread: Boolean get() = unreadJobs.isNotEmpty()

    /** What "Mark all read" reads, whichever part of the list it is in. */
    val unreadJobs: List<AutomationJob>
        get() = (pressing.filter { it.unread } + unread).map { it.job } + hiddenUnread

    /** The filters worth offering: All, then the ones with something in them. */
    val filters: List<AutomationListFilter>
        get() = if (needsCount == 0 && failedCount == 0) {
            emptyList()
        } else {
            listOfNotNull(
                AutomationListFilter.All,
                AutomationListFilter.NeedsYou.takeIf { needsCount > 0 },
                AutomationListFilter.Failed.takeIf { failedCount > 0 }
            )
        }
}

/** The list's filter, as the desktop's: every automation, the ones waiting on an answer, or the failed. */
enum class AutomationListFilter(val keeps: (AutomationJob) -> Boolean) {
    All({ true }),
    NeedsYou(::automationNeedsAnswer),
    Failed(::automationFailed)
}

private fun AutomationJob.skipUi(
    project: String?,
    clock: AutomationClock,
    machines: List<AutomationMachine>
): AutomationSkipUi? {
    if (!hasOnOffSwitch || scheduleMode == "event" || archivedTargets.containsAll(runTargets)) {
        return null
    }
    if (automationOnHold(this, project) || isPaused(clock, project)) return null
    return AutomationNextRun.of(this, machines, clock)
        ?.let { AutomationSkipUi(it.skipTime(), skipped = it.skips != null) }
}

/**
 * One flat feed rather than a directory. A project's page lists only the jobs that
 * run in it, and a job that runs only there needs no scope tag. The computers a job
 * runs on follow, once there's more than one to name. [filter] keeps only the rows
 * waiting on an answer, or the ones that failed or can't run, and lets go once none are
 * left.
 */
internal fun AutomationsState.listState(
    project: String?,
    projectCount: Int,
    clock: AutomationClock,
    filter: AutomationListFilter = AutomationListFilter.All
): AutomationsUiState {
    val nowSecs = clock.now.epochSecond
    val inProject = if (project == null) jobs else jobs.filter { project in it.runTargets }
    val failedCount = inProject.count(AutomationListFilter.Failed.keeps)
    val needsCount = inProject.count(AutomationListFilter.NeedsYou.keeps)
    val active = filter.takeIf { inProject.any(it.keeps) } ?: AutomationListFilter.All
    val filtering = active != AutomationListFilter.All
    val shown = inProject.filter(active.keeps)
    val rows = automationsSortedForList(shown).map { job ->
        val chip = automationRowChip(job, clock)
        val hold = automationRowHold(job, project)
        val held = hold.takeIf { chip == null }
        AutomationRowUi(
            job = job,
            scope = listOfNotNull(
                automationScopeLabel(job, projectCount).takeUnless {
                    project != null && job.runsIn.size <= 1
                },
                AutomationMachines.label(job, machines)
            ).joinToString(" · "),
            status = held ?: automationRowStatusText(job, clock, machines),
            statusTone = if (held != null) AutomationTone.Orange else automationStatusTone(job),
            action = automationRowAction(job),
            chip = chip,
            hold = hold,
            skip = if (canSkip) job.skipUi(project, clock, machines) else null
        )
    }
    val (pressing, rest) = rows.partition { automationPressing(it.job) < NOT_PRESSING }
    return AutomationsUiState(
        loaded = loaded,
        project = project,
        pressing = pressing,
        unread = rest.filter { it.unread },
        read = rest.filterNot { it.unread },
        allCount = inProject.size,
        needsCount = needsCount,
        failedCount = failedCount,
        filter = active,
        hiddenUnread = if (filtering) {
            inProject.filter { it.unread > 0 && !active.keeps(it) }
        } else {
            emptyList()
        },
        pausedUntil = pause(nowSecs)?.untilText(clock).takeIf { project == null },
        pausable = project == null && pausable(nowSecs),
        pausing = pausing,
        created = created?.let { made ->
            val job = jobs.firstOrNull { it.id == made.id }
            AutomationCreatedUi(
                id = made.id,
                name = made.name,
                text = automationCreatedText(job, machines, clock),
                canRun = job != null && job.valid && job.canRunNow
            )
        },
        error = error
    )
}
