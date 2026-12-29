import Foundation

/// What an automation's row has to say, most pressing first: it can't run, it needs
/// you, its last run failed its checks, or its last run failed. The row, the list's
/// order and its filters all read it from here, as the desktop's `jobStanding.ts`.
enum AutomationStanding {
    case cantRun, needsYou, checksFailed, failed
}

/// The results a run ends in when it failed; their dot is red.
let automationFailedResults: Set<String> = ["error", "timed-out", "context-full"]

/// Whether it has looked, and found nothing, since the last run it recorded.
func automationQuietSinceLastRun(_ job: AutomationJob) -> Bool {
    job.quietAt.map { $0 > job.lastRunAt ?? 0 } ?? false
}

/// How the last run went wrong; one that has since found nothing to do works again.
/// An older Mac doesn't say how the checks went, so
/// there a finished run counts as a good one.
func automationLastRunTrouble(_ job: AutomationJob) -> AutomationStanding? {
    if automationQuietSinceLastRun(job) { return nil }
    if job.lastResult == "completed", job.lastVerified == false { return .checksFailed }
    return automationFailedResults.contains(job.lastResult) ? .failed : nil
}

/// A failed last run is news on an automation that is on and not doing anything
/// else right now; one that's off waits for whoever turns it back on.
func automationStanding(_ job: AutomationJob) -> AutomationStanding? {
    if !job.valid { return .cantRun }
    if !job.asks.isEmpty { return .needsYou }
    return job.enabled && !job.running ? automationLastRunTrouble(job) : nil
}

/// A question of the job's waits for your answer: the list's "Needs you" filter keeps it.
func automationNeedsAnswer(_ job: AutomationJob) -> Bool {
    automationStanding(job) == .needsYou
}

/// The last run failed, or failed its checks, so running it again is a retry.
func automationLastRunFailed(_ job: AutomationJob) -> Bool {
    let standing = automationStanding(job)
    return standing == .checksFailed || standing == .failed
}

/// The list's "Failed" filter keeps the ones that can't run too.
func automationFailed(_ job: AutomationJob) -> Bool {
    automationLastRunFailed(job) || automationStanding(job) == .cantRun
}

/// Jobs waiting on the user lead the list: first a question to answer, then a setup
/// that can't run and would otherwise sink for want of a last run.
func automationPressing(_ job: AutomationJob) -> Int {
    switch automationStanding(job) {
    case .needsYou: 0
    case .cantRun: 1
    default: 2
    }
}

/// A question holds the runs of the project it was asked in, and so does the copy the
/// last run left there; the job's other projects still run. On a project's page only
/// that project counts.
func automationHeld(_ job: AutomationJob, project: String? = nil) -> Bool {
    guard job.valid, job.enabled else { return false }
    let live = job.runTargets.filter { !job.archivedTargets.contains($0) }
    let asked = job.asks.filter(\.holdsJob)
    let copies = Set((job.holds ?? []).map(\.project))
    guard !live.isEmpty, !asked.isEmpty || !copies.isEmpty else { return false }
    return (project.map { [$0] } ?? live).allSatisfy { name in
        copies.contains(name) || asked.contains { $0.project.isEmpty || $0.project == name }
    }
}

/// Held, with a next run that waits for it. False for a job only you start.
func automationOnHold(_ job: AutomationJob, project: String? = nil) -> Bool {
    job.scheduleMode != "manual" && automationHeld(job, project: project)
}

/// An on-hold job's words where its next run would stand.
func automationHoldLabel(_ job: AutomationJob, project: String? = nil) -> String {
    let asked = job.asks.contains { ask in
        ask.holdsJob && (project == nil || ask.project.isEmpty || ask.project == project)
    }
    return asked ? "On hold until you answer" : "On hold"
}

/// The row's line for a hold: what to do so the job runs again.
func automationRowHold(_ job: AutomationJob, project: String? = nil) -> String? {
    guard job.asks.isEmpty else {
        return automationOnHold(job, project: project) ? automationHoldLabel(job, project: project) : nil
    }
    let copies = (job.holds ?? []).filter { project == nil || $0.project == project }
    guard !job.running, let copy = copies.first, automationHeld(job, project: project) else { return nil }
    let which = copies.count > 1
        ? "the \(copies.count) copies its last runs left" : "\(copy.copyName), the last run's copy"
    return "On hold until you remove \(which)"
}
