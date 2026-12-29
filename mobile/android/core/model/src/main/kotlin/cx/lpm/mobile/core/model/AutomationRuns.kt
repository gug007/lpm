package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** A run going now in one project (PROTOCOL.md, JobLiveRun; iOS `AutomationRuns.swift`). */
data class AutomationLiveRun(
    val project: String,
    val since: Long?,
    /** Stop was pressed and it hasn't ended yet. */
    val stopping: Boolean,
    val runningStep: String,
    val runningInName: String,
    val takeOverIn: String,
    /**
     * On a reply: the entry it follows, with the message it answers, or nothing when it
     * carries on from an answer, which its question already shows.
     */
    val follows: Long?,
    val question: String,
    /** The project it works in, when that isn't [project]: a copy made for the run. */
    val runningIn: String = "",
    /** "CI failed on main", when it wasn't its schedule. */
    val startedBy: String = ""
) {
    companion object {
        fun parse(o: JsonObject): AutomationLiveRun = AutomationLiveRun(
            project = o.string("project").orEmpty(),
            since = o.long("since"),
            stopping = o.bool("stopping") ?: false,
            runningStep = o.string("runningStep").orEmpty(),
            runningInName = o.string("runningInName").orEmpty(),
            takeOverIn = o.string("takeOverIn").orEmpty(),
            follows = o.long("follows"),
            question = o.string("question").orEmpty(),
            runningIn = o.string("runningIn").orEmpty(),
            startedBy = o.string("startedBy").orEmpty()
        )
    }
}

/**
 * An automation's run the way one project's page sees it. [run] is null when none goes
 * there, and from an older Mac, which only says that the automation runs.
 */
data class AutomationRunHere(
    val running: Boolean = false,
    val since: Long? = null,
    val step: String = "",
    val inName: String = "",
    val takeOverIn: String = "",
    val run: AutomationLiveRun? = null
) {
    val stopping: Boolean get() = run?.stopping == true
}

fun AutomationJob.runHere(project: String): AutomationRunHere {
    val runs = liveRuns
    if (!running || runs == null) {
        return AutomationRunHere(running, runningSince, runningStep, runningInName, takeOverIn)
    }
    val run = runs.firstOrNull { it.project == project } ?: return AutomationRunHere()
    return AutomationRunHere(
        running = true,
        since = run.since,
        step = run.runningStep,
        inName = run.runningInName,
        takeOverIn = run.takeOverIn,
        run = run
    )
}

/** Every run it has going was asked to stop. */
val AutomationJob.isStopping: Boolean
    get() = running && !liveRuns.isNullOrEmpty() && liveRuns.all { it.stopping }

/**
 * The copy an automation's last run left in a project: nothing runs there again until
 * it's removed (PROTOCOL.md, JobCopyHold; iOS `AutomationHolds.swift`).
 */
data class AutomationCopyHold(
    val project: String,
    val copy: String,
    val copyName: String,
    /** When the run that made it ended. */
    val since: Long?
) {
    companion object {
        fun parse(o: JsonObject): AutomationCopyHold = AutomationCopyHold(
            project = o.string("project").orEmpty(),
            copy = o.string("copy").orEmpty(),
            copyName = o.string("copyName").orEmpty(),
            since = o.long("since")
        )
    }
}

/** A run turned away because the last one's copy was still there. */
const val AUTOMATION_SKIPPED_FOR_COPY = "skipped-pending-copy"

/** What holds its next run up in [project]; null while it runs there. */
fun AutomationJob.copyHold(project: String): AutomationCopyHold? =
    if (!valid || !enabled || runHere(project).running) {
        null
    } else {
        holds?.firstOrNull { it.project == project }
    }

/** The folders a run now starts in: everywhere no copy holds it up. */
val AutomationJob.openTargets: List<String>
    get() = runTargets.filter { name -> holds.orEmpty().none { it.project == name } }

/**
 * A question waiting for its answer holds the next run back, and so does the copy the
 * last one left.
 */
val AutomationJob.canRunNow: Boolean get() = !held && openTargets.isNotEmpty()

/**
 * Its last result only says a run was turned away, and [AutomationJob.holds] says
 * whether one still would be.
 */
val AutomationJob.lastRunWasTurnedAway: Boolean
    get() = holds != null && lastResult == AUTOMATION_SKIPPED_FOR_COPY
