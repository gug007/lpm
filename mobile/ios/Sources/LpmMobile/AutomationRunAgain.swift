import Foundation

/// Whether `thread` is the newest run and can be offered another go: it went wrong,
/// or somebody stopped it. One turned away while the last run's copy waits isn't a
/// newer run, and neither is an answer's command.
func automationOffersRunAgain(_ threads: [AutomationThread], _ thread: AutomationThread) -> Bool {
    let newest = threads.last { !$0.root.onAnswer && $0.root.result != automationSkippedForCopy }
    guard newest?.id == thread.id else { return false }
    let run = thread.root
    return ["canceled", "error", "timed-out"].contains(run.result) || run.checkFailed
}

/// Why it can't start right now, if it can't.
func automationRunAgainBlocked(_ job: AutomationJob, _ project: String) -> String? {
    if job.runHere(project).running { return "It's already running" }
    if !job.valid { return "Fix its settings first" }
    if job.asks.contains(where: { $0.holdsJob && ($0.project.isEmpty || $0.project == project) }) {
        return "Answer or skip its question first"
    }
    if job.copyHold(in: project) != nil { return "Remove the last run's copy first" }
    return job.enabled ? nil : "Turn it on to run it"
}
