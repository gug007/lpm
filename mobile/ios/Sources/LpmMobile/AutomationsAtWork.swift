import Foundation

/// An automation at work in a project, as the projects list shows it under the
/// project's agents.
struct AutomationAtWork: Identifiable, Hashable {
    let jobId: String
    let name: String
    /// The project the run is the automation's own in, which its page and Stop go by.
    let project: String
    let needsYou: Bool
    /// Unix seconds: when the run began, or when it asked.
    let since: Int?
    let running: Bool
    let stopping: Bool

    var id: String { "\(project)\n\(jobId)" }

    var stateLabel: String { needsYou ? automationWaitingLabel : stopping ? "Stopping…" : "Running" }
}

/// Every automation running or waiting for an answer, by the project it works in,
/// the ones that need you first. A run in a copy of its project shows under the copy
/// once `listed` has it.
func automationsAtWork(_ jobs: [AutomationJob], listed: Set<String>) -> [String: [AutomationAtWork]] {
    var places: [String: [AutomationAtWork]] = [:]
    for job in jobs {
        for project in job.runTargets where !project.isEmpty {
            let here = job.liveRuns == nil && job.runTargets.count > 1 ? nil : job.runHere(project)
            let ask = job.asks.first { $0.project == project || ($0.project.isEmpty && job.runTargets.count == 1) }
            let running = here?.running == true
            guard running || ask != nil else { continue }
            let copy = here?.run?.runningIn ?? ""
            let line = AutomationAtWork(jobId: job.id, name: job.displayName, project: project,
                                        needsYou: ask != nil, since: ask.map(\.askedAt) ?? here?.since,
                                        running: running, stopping: here?.stopping == true)
            places[listed.contains(copy) ? copy : project, default: []].append(line)
        }
    }
    return places.mapValues { lines in
        lines.sorted { a, b in
            a.needsYou == b.needsYou ? (a.since ?? 0) < (b.since ?? 0) : a.needsYou
        }
    }
}
