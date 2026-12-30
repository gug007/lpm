import Foundation

/// A run going now in one project (PROTOCOL.md, JobLiveRun).
struct AutomationLiveRun: Equatable {
    let project: String
    let since: Int?
    /// Stop was pressed and it hasn't ended yet.
    let stopping: Bool
    let runningStep: String
    let runningInName: String
    /// The copy the run works in, or empty.
    let runningIn: String
    let takeOverIn: String
    /// On a reply: the entry it follows, with the message it answers, or nothing
    /// when it carries on from an answer, which its question already shows.
    let follows: Int?
    let question: String
    /// "CI failed on main", when it wasn't its schedule.
    let startedBy: String

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        since = o["since"] as? Int
        stopping = o["stopping"] as? Bool ?? false
        runningStep = o["runningStep"] as? String ?? ""
        runningInName = o["runningInName"] as? String ?? ""
        runningIn = o["runningIn"] as? String ?? ""
        takeOverIn = o["takeOverIn"] as? String ?? ""
        follows = o["follows"] as? Int
        question = o["question"] as? String ?? ""
        startedBy = o["startedBy"] as? String ?? ""
    }
}

/// An automation's run the way one project's page sees it. `run` is nil when none
/// goes there, and from an older Mac, which only says that the automation runs.
struct AutomationRunHere: Equatable {
    let running: Bool
    let since: Int?
    let step: String
    let inName: String
    let takeOverIn: String
    let run: AutomationLiveRun?

    var stopping: Bool { run?.stopping == true }
}

extension AutomationJob {
    func runHere(_ project: String) -> AutomationRunHere {
        guard running, let liveRuns else {
            return AutomationRunHere(running: running, since: runningSince, step: runningStep,
                                     inName: runningInName, takeOverIn: takeOverIn, run: nil)
        }
        let run = liveRuns.first { $0.project == project }
        return AutomationRunHere(running: run != nil, since: run?.since, step: run?.runningStep ?? "",
                                 inName: run?.runningInName ?? "", takeOverIn: run?.takeOverIn ?? "", run: run)
    }

    /// Every run it has going was asked to stop.
    var isStopping: Bool {
        guard running, let liveRuns, !liveRuns.isEmpty else { return false }
        return liveRuns.allSatisfy(\.stopping)
    }
}

/// "Running" under a minute, then "Running — 4m" and "Running — 1h 12m".
func automationRunningFor(_ since: Int?, now: Date) -> String { "Running" + elapsed(since, now: now) }

private func elapsed(_ since: Int?, now: Date) -> String {
    let secs = since.map { Int(now.timeIntervalSince1970) - $0 } ?? 0
    if secs < 60 { return "" }
    let mins = secs / 60
    return mins < 60 ? " — \(mins)m" : " — \(mins / 60)h \(mins % 60)m"
}

private func moreProjects(_ n: Int) -> String { "\(n) more \(n == 1 ? "project" : "projects")" }

/// What a project's page calls the runs going now: the one here first, and where
/// else it runs.
func automationRunsTitle(_ project: String, _ runs: [AutomationLiveRun], now: Date,
                         label: (String) -> String) -> String {
    let here = runs.first { $0.project == project }
    let others = runs.filter { $0.project != project && !$0.stopping }
    if let here, here.stopping {
        return others.isEmpty ? "Stopping…" : "Stopping here, still running in \(moreProjects(others.count))"
    }
    if let here {
        let place = others.isEmpty ? "" : " here and in \(moreProjects(others.count))"
        return "Running\(place)\(elapsed(here.since, now: now))"
    }
    guard let first = others.first else { return "Stopping…" }
    let place = others.count == 1 ? label(first.project) : "\(others.count) other projects"
    return "Running in \(place)\(elapsed(others.compactMap(\.since).min(), now: now))"
}

/// The Stop that reaches every run going, or the only one left to stop.
struct AutomationStopChoice: Equatable {
    let label: String
    /// The one project it stops the run in; nil is every project.
    var project: String?
    var disabled = false
}

/// Nil from an older Mac, which doesn't say where the automation runs.
func automationStopChoice(_ job: AutomationJob, project: String,
                          label: (String) -> String) -> AutomationStopChoice? {
    guard job.running, let runs = job.liveRuns, !runs.isEmpty else { return nil }
    let going = runs.filter { !$0.stopping }
    guard let first = going.first else {
        return AutomationStopChoice(label: runs.count > 1 ? "Stop all \(runs.count)" : "Stop", disabled: true)
    }
    if going.count > 1 { return AutomationStopChoice(label: "Stop all \(going.count)") }
    return AutomationStopChoice(label: first.project == project ? "Stop" : "Stop in \(label(first.project))",
                                project: first.project)
}

/// What a stop pressed while the project is still being copied comes to.
func automationStoppingNote(_ here: AutomationRunHere, runKind: String) -> String? {
    guard here.stopping, here.step == "copy" else { return nil }
    let worker = switch runKind {
    case "cmd": "command"
    case "action": "action"
    default: "agent"
    }
    return "It ends as soon as the project is copied. The \(worker) won't start."
}

/// What started the run at its page's top: "Run started 09:00 · CI failed on main".
func automationRunStartText(_ here: AutomationRunHere) -> String? {
    guard let since = here.since, since > 0 else { return nil }
    let at = Date(timeIntervalSince1970: TimeInterval(since)).formatted(date: .omitted, time: .shortened)
    let by = here.run?.startedBy ?? ""
    return "Run started \(at)\(by.isEmpty ? "" : " · \(by)")"
}

/// What a live run is doing or where it is, above what it has said so far.
func automationRunPlaceText(_ here: AutomationRunHere) -> String? {
    switch here.step {
    case "check": return "Checking for work…"
    case "copy": return "Copying the project…"
    default: return here.inName.isEmpty ? nil : "Working in \(here.inName)"
    }
}
