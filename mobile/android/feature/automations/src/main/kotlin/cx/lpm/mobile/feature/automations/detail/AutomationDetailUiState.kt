package cx.lpm.mobile.feature.automations.detail

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.core.data.automations.automationKey
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.model.AUTOMATION_SKIPPED_FOR_COPY
import cx.lpm.mobile.core.model.AUTOMATION_WAITING_LABEL
import cx.lpm.mobile.core.model.AutomationCopyHold
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationMemory
import cx.lpm.mobile.core.model.AutomationRunHere
import cx.lpm.mobile.core.model.copyHold
import cx.lpm.mobile.core.model.lastRunWasTurnedAway
import cx.lpm.mobile.core.model.pauseNow
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationHostClock
import cx.lpm.mobile.feature.automations.format.AutomationMachines
import cx.lpm.mobile.feature.automations.format.AutomationNextRun
import cx.lpm.mobile.feature.automations.format.AutomationStopChoice
import cx.lpm.mobile.feature.automations.format.AutomationThread
import cx.lpm.mobile.feature.automations.format.AutomationTimes
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.format.automationAgentText
import cx.lpm.mobile.feature.automations.format.automationDurationText
import cx.lpm.mobile.feature.automations.format.automationEntryLabel
import cx.lpm.mobile.feature.automations.format.automationEntryTone
import cx.lpm.mobile.feature.automations.format.automationFailedLine
import cx.lpm.mobile.feature.automations.format.automationFirstLine
import cx.lpm.mobile.feature.automations.format.automationHoldLabel
import cx.lpm.mobile.feature.automations.format.automationHoldSince
import cx.lpm.mobile.feature.automations.format.automationHoldText
import cx.lpm.mobile.feature.automations.format.automationLastRunLabel
import cx.lpm.mobile.feature.automations.format.automationLastRunTone
import cx.lpm.mobile.feature.automations.format.automationMatching
import cx.lpm.mobile.feature.automations.format.automationOnHold
import cx.lpm.mobile.feature.automations.format.automationPillText
import cx.lpm.mobile.feature.automations.format.automationPillTone
import cx.lpm.mobile.feature.automations.format.automationQuietSinceLastRun
import cx.lpm.mobile.feature.automations.format.automationRunPlaceText
import cx.lpm.mobile.feature.automations.format.automationScheduleText
import cx.lpm.mobile.feature.automations.format.automationScopeText
import cx.lpm.mobile.feature.automations.format.automationStopChoice
import cx.lpm.mobile.feature.automations.format.automationStoppingNote
import cx.lpm.mobile.feature.automations.format.automationThreadAnswered
import cx.lpm.mobile.feature.automations.format.automationThreads
import cx.lpm.mobile.feature.automations.format.automationUsdText
import cx.lpm.mobile.feature.automations.format.isPaused
import cx.lpm.mobile.feature.automations.format.untilText
import cx.lpm.mobile.feature.automations.ui.automationAskWhen

/** A moment on the right of a row: the clock time, and how long ago under it. */
@Immutable
data class TimeRowUi(val value: String, val detail: String, val tone: AutomationTone)

/** What the "Does" group holds; null when the job has nothing to say there. */
@Immutable
data class SetupUi(
    val summary: String,
    /** A command reads in monospace; a prompt doesn't. */
    val monospace: Boolean,
    /** The prompt's opening line, what the folded group shows. */
    val firstLine: String,
    val agent: String?,
    val duplicate: Boolean,
    val runsIn: String?,
    /** The computers it runs on, once there's more than one to name. */
    val runsOn: String? = null
)

/** That its runs build on what earlier ones wrote down. */
@Immutable
data class MemoryUi(
    val saved: String,
    /** The session to open; null before the first save, and for a job in no project. */
    val session: String?
)

/** Why the next run waits for the last one's copy to go. */
@Immutable
data class HoldUi(
    val since: String,
    val text: String,
    /** The copy while it's still in the projects list, to open and remove. */
    val copy: String?
)

/** One run (with its replies) in the history. */
@Immutable
data class RunRowUi(
    val rootAt: Long,
    val label: String,
    val tone: AutomationTone,
    val unread: Boolean,
    /**
     * An agent's answer opens with its point, so its first line previews well; a command's log
     * opens with boilerplate, and only one that failed says a line of it.
     */
    val preview: String?,
    val meta: String
)

@Immutable
data class AutomationDetailUiState(
    /** The project whose runs it shows. */
    val project: String = "",
    /** The others a shared automation runs in, to switch between; empty with one. */
    val projects: List<ProjectChoiceUi> = emptyList(),
    val loaded: Boolean = false,
    val job: AutomationJob? = null,
    /** Run, stop or enable sent and not answered yet. */
    val pending: Boolean = false,
    val scheduleOpen: Boolean = false,
    val setupOpen: Boolean = false,
    val scope: String = "",
    val pill: String = "",
    val pillTone: AutomationTone = AutomationTone.Secondary,
    val schedule: String = "",
    val nextRun: String? = null,
    /** The run before it, left out: "Tomorrow at 2:00 AM". */
    val skips: String? = null,
    /** Whose clock the schedule's times are, once that isn't this phone's. */
    val clockNote: String? = null,
    /** When it last looked and found nothing, once that's later than [lastRun]. */
    val lastCheck: TimeRowUi? = null,
    val lastRun: TimeRowUi? = null,
    val setup: SetupUi? = null,
    val memory: MemoryUi? = null,
    /** The run going now, as this page's project sees it. */
    val here: AutomationRunHere = AutomationRunHere(),
    /** The run's output so far, while it runs here. */
    val live: String? = null,
    /** What the run is doing or where it is, or what stopping it comes to. */
    val liveNote: String? = null,
    /** The conversation the run going now is a reply in, which is where it's read. */
    val liveRoot: Long? = null,
    val stop: AutomationStopChoice? = null,
    val hold: HoldUi? = null,
    /** What the job's projects are called. */
    val labels: Map<String, String> = emptyMap(),
    val runs: List<RunRowUi> = emptyList(),
    val historyLoading: Boolean = false,
    val error: String? = null,
    /** Under each open question, by its id, what happens if nobody answers in time. */
    val askWhen: Map<String, String> = emptyMap(),
    /** An answer is out and not acknowledged yet. */
    val answering: Boolean = false,
    val askError: String? = null
) {
    fun label(project: String): String = labels[project] ?: project

    /** Where the job waits on question [askId] — the project it's answered in. */
    fun askProject(askId: String): String =
        job?.asks?.firstOrNull { it.id == askId }?.project.orEmpty()
}

internal fun AutomationsState.detailState(
    project: String,
    jobId: String,
    clock: AutomationClock,
    scheduleOpen: Boolean,
    setupOpen: Boolean,
    projects: ProjectsState = ProjectsState()
): AutomationDetailUiState {
    val key = automationKey(project, jobId)
    val job = automationMatching(jobs, project, jobId)
    val entries = history[key]
    val here = job?.runHere(project) ?: AutomationRunHere()
    val hold = job?.copyHold(project)
    val threads = automationThreads(entries.orEmpty())
    val base = AutomationDetailUiState(
        project = project,
        loaded = loaded,
        job = job,
        pending = key in pending,
        scheduleOpen = scheduleOpen,
        setupOpen = setupOpen,
        runs = threads
            // The line at the top says why nothing runs, so the runs it turned away don't.
            .filter { hold == null || it.root.result != AUTOMATION_SKIPPED_FOR_COPY }
            .sortedByDescending { it.tail.at }
            .map { it.row(job?.runKind.orEmpty(), clock) },
        historyLoading = key in historyLoading && entries == null,
        error = error
    )
    if (job == null) return base
    val askKeys = job.asks.map { automationKey(it.project, jobId) }.distinct()
    val lastRunAt = job.lastRunAt
    return base.copy(
        scope = automationScopeText(job),
        pill = automationPillText(job, clock, project, machines),
        pillTone = automationPillTone(job, clock, project),
        projects = job.projectChoices(projects),
        schedule = automationScheduleText(job),
        nextRun = job.nextRunText(project, machines, clock),
        skips = job.skipsText(project, machines, clock),
        clockNote = AutomationHostClock.of(job.machines.map { it.id }, machines)
            ?.note(AutomationTimes.of(job), clock),
        lastCheck = job.quietAt?.takeIf { automationQuietSinceLastRun(job) }?.let {
            TimeRowUi(
                value = clock.clock(it),
                detail = "Nothing new · ${clock.relative(it)}",
                tone = AutomationTone.Secondary
            )
        },
        lastRun = lastRunAt?.let {
            val ago = clock.relative(it)
            TimeRowUi(
                value = clock.clock(it),
                detail = if (job.lastResult.isEmpty() || job.lastRunWasTurnedAway) {
                    ago
                } else {
                    "${automationLastRunLabel(job)} · $ago"
                },
                tone = if (job.lastRunWasTurnedAway) {
                    AutomationTone.Secondary
                } else {
                    automationLastRunTone(job)
                }
            )
        },
        setup = job.setup(AutomationMachines.label(job, machines)),
        memory = job.memory?.ui(project, clock),
        here = here,
        live = if (here.running) liveOutput[key]?.text.orEmpty() else null,
        liveNote = if (here.stopping) {
            automationStoppingNote(here, job.runKind)
        } else {
            automationRunPlaceText(here)
        },
        liveRoot = automationThreadAnswered(here.run, threads)?.root?.at,
        stop = automationStopChoice(job, project, projects::projectLabel),
        hold = hold?.ui(clock, projects),
        labels = job.runTargets.associateWith(projects::projectLabel),
        askWhen = job.asks.associate {
            it.id to automationAskWhen(it, clock.now.epochSecond, clock::clock)
        },
        answering = askKeys.any { it in pending },
        askError = askKeys.firstNotNullOfOrNull(askError::get)
    )
}

private fun AutomationJob.projectChoices(projects: ProjectsState): List<ProjectChoiceUi> =
    if (runTargets.size < 2) {
        emptyList()
    } else {
        runTargets.map {
            ProjectChoiceUi(it, projects.projectLabel(it), unread = unreadIn?.get(it) ?: 0)
        }
    }

private fun AutomationJob.nextRunText(
    project: String,
    machines: List<AutomationMachine>,
    clock: AutomationClock
): String? {
    if (automationOnHold(this, project)) return automationHoldLabel(this, project)
    if (isPaused(clock, project)) {
        val until = pauseNow(clock.now.epochSecond)?.untilText(clock).orEmpty()
        return "Paused ${until.ifEmpty { "until you resume" }}"
    }
    return AutomationNextRun.of(this, machines, clock)?.onClock()
}

private fun AutomationJob.skipsText(
    project: String,
    machines: List<AutomationMachine>,
    clock: AutomationClock
): String? {
    if (automationOnHold(this, project) || isPaused(clock, project)) return null
    return AutomationNextRun.of(this, machines, clock)?.skips?.let(clock::clock)
}

private fun AutomationCopyHold.ui(clock: AutomationClock, projects: ProjectsState): HoldUi {
    val listed = projects.project(copy) != null
    return HoldUi(
        since = automationHoldSince(since, clock),
        text = automationHoldText(
            copy = if (listed) projects.projectLabel(copy) else copyName,
            removing = !listed && copy in projects.removedHere
        ),
        copy = copy.takeIf { listed }
    )
}

private fun AutomationMemory.ui(project: String, clock: AutomationClock): MemoryUi {
    val at = saved[project]
    return MemoryUi(
        saved = at?.let {
            "Saved ${relativeAgo(it, clock.now.epochSecond)}"
        } ?: "Nothing saved yet",
        session = session.takeIf { at != null && project.isNotEmpty() }
    )
}

private fun AutomationJob.setup(runsOn: String?): SetupUi? {
    val showsAgent = runKind == "prompt"
    val showsTargets = runsIn.size > 1
    if (summary.isEmpty() && !showsAgent && !duplicate && !showsTargets &&
        runsOn == null
    ) {
        return null
    }
    return SetupUi(
        summary = summary,
        monospace = runKind == "cmd",
        firstLine = automationFirstLine(summary).orEmpty(),
        agent = if (showsAgent) automationAgentText(this) else null,
        duplicate = duplicate,
        runsIn = if (showsTargets) runsIn.joinToString(", ") else null,
        runsOn = runsOn
    )
}

private fun AutomationThread.row(runKind: String, clock: AutomationClock): RunRowUi {
    val entry = tail
    val meta = buildList {
        add(clock.clock(entry.at))
        if (root.startedBy.isNotEmpty()) add(root.startedBy)
        if (root.ranOn.isNotEmpty()) add("on ${root.ranOn}")
        entry.durationSecs?.takeIf { it > 0 }?.let { add(automationDurationText(it)) }
        entry.costUsd?.takeIf { it > 0 }?.let { add(automationUsdText(it)) }
        if (entry.count > 1 && entry.result != AUTOMATION_SKIPPED_FOR_COPY) add("×${entry.count}")
        if (replies.isNotEmpty()) {
            add("${replies.size} repl${if (replies.size == 1) "y" else "ies"}")
        }
        if (entry.copy.isNotEmpty()) add(entry.copy)
    }
    return RunRowUi(
        rootAt = root.at,
        label = if (waiting) AUTOMATION_WAITING_LABEL else automationEntryLabel(entry),
        tone = if (waiting) AutomationTone.Orange else automationEntryTone(entry),
        unread = unread,
        preview = if (runKind == "prompt") {
            automationFirstLine(entry.output)
        } else {
            automationFailedLine(entry, runKind)
        },
        meta = meta.joinToString(" · ")
    )
}
