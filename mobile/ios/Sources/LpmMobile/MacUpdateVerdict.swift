import SwiftUI

/// Whether now is a good time to update the Mac, the worst first. `calm`: nothing
/// running; `safe`: only work that carries on through the restart.
enum UpdateVerdict: Equatable {
    case calm, safe, waits, stops

    /// What the update offer's button says.
    var action: String {
        switch self {
        case .stops: return "Review"
        case .waits: return "Update After"
        case .safe, .calm: return "Update"
        }
    }

    var symbol: String? {
        switch self {
        case .safe: return "checkmark.shield.fill"
        case .waits: return "clock.fill"
        case .stops: return "exclamationmark.octagon.fill"
        case .calm: return nil
        }
    }

    var tint: Color {
        switch self {
        case .safe: return .green
        case .waits: return .orange
        case .stops: return .red
        case .calm: return .secondary
        }
    }
}

extension RestartImpact {
    var verdict: UpdateVerdict {
        if !stops.isEmpty { return .stops }
        if !waits.isEmpty { return .waits }
        return keeps > 0 ? .safe : .calm
    }

    /// Whether Update When Done has anything to wait for: agents finish their
    /// turns and actions end, but an editor or ssh session never does.
    var canWait: Bool { !waits.isEmpty || stops.contains { $0.agents > 0 } }

    /// The line under the update offer; empty when nothing is running.
    var line: String {
        switch verdict {
        case .stops: return "\(stoppedWork) would stop · \(whereStops)"
        case .waits: return "Waits for \(waitedActions) · then installs"
        case .safe: return "Safe now · \(agentsKeepRunning(keeps))"
        case .calm: return ""
        }
    }

    var reviewTitle: String {
        if !stops.isEmpty { return "Updating now stops \(stoppedWork)" }
        return "\(waitedActions) \(waits.count == 1 ? "is" : "are") still running"
    }

    func reviewMessage(mac: String) -> String {
        var parts: [String] = []
        if !stops.isEmpty {
            let places = stops.map { "\($0.name) (\($0.detail))" }.formatted(.list(type: .and))
            let why = hosting
                ? "They were opened before “Keep agents running when lpm quits” was on; new terminals keep running."
                : "“Keep agents running when lpm quits” is off in Settings › Agents on \(mac)."
            parts.append("lpm restarts on \(mac), and these terminals don't keep running through it: \(places). "
                + "Agents there stop mid-task, and other programs end. \(why)")
        }
        if waits.count == 1 {
            parts.append("\(waits[0].action) runs inside lpm, so the restart stops it.")
        } else if !waits.isEmpty {
            parts.append("\(waitedList) run inside lpm, so the restart stops them.")
        }
        parts.append(keptLine)
        return parts.joined(separator: "\n\n")
    }

    var keptLine: String {
        keeps == 0
            ? "Services keep running through the restart."
            : "\(agentsKeepRunning(keeps)) through the restart, and so do services."
    }

    /// Each action by the name its button shows, where the project has it.
    func labeled(_ projects: [Project]) -> RestartImpact {
        guard !waits.isEmpty else { return self }
        var labeled = self
        labeled.waits = waits.map { wait in
            var wait = wait
            let action = projects.first { $0.name == wait.project }?.actions
                .flatMap(\.runnableLeaves).first { $0.name == wait.action }
            if let action { wait.action = action.shortName }
            return wait
        }
        return labeled
    }

    /// "1 agent", "2 terminals", "1 agent and 1 terminal".
    var stoppedWork: String {
        work(stops.reduce(0) { $0 + $1.agents }, stops.reduce(0) { $0 + $1.terminals }, joiner: " and ")
    }

    private var whereStops: String {
        var names: [String] = []
        for stop in stops where !names.contains(stop.name) { names.append(stop.name) }
        return names.count == 1 ? names[0] : "\(names.count) projects"
    }

    private var waitedActions: String {
        waits.count == 1 ? waits[0].action : counted(waits.count, "action")
    }

    /// The same action running in two projects (a project and its copy) says
    /// which is which.
    private var waitedList: String {
        let labels = waits.map(\.action)
        let clash = Set(labels).count < labels.count
        return waits.map { clash ? "\($0.action) in \($0.name)" : $0.action }.formatted(.list(type: .and))
    }
}

extension RestartImpact.Stop {
    /// "1 agent", "2 terminals", "1 agent, 1 terminal".
    var detail: String { work(agents, terminals, joiner: ", ") }
}

extension ScheduledUpdate {
    var waitingLine: String { waiting.isEmpty ? "Starting soon" : "Waiting for \(waiting)" }
}

extension LandedUpdate.Outcome {
    /// "3 agents kept running · 1 agent stopped mid-task"; empty when nothing ran.
    var summary: String {
        [
            kept > 0 ? "\(counted(kept, "agent")) kept running" : nil,
            stopped > 0 ? "\(counted(stopped, "agent")) stopped mid-task" : nil,
            ended > 0 ? "\(counted(ended, "terminal")) ended" : nil,
            actions > 0 ? "\(counted(actions, "action")) stopped" : nil,
        ]
        .compactMap { $0 }
        .joined(separator: " · ")
    }
}

/// "1 agent keeps running", "3 agents keep running".
private func agentsKeepRunning(_ count: Int) -> String {
    "\(counted(count, "agent")) \(count == 1 ? "keeps" : "keep") running"
}

private func work(_ agents: Int, _ terminals: Int, joiner: String) -> String {
    [agents > 0 ? counted(agents, "agent") : nil, terminals > 0 ? counted(terminals, "terminal") : nil]
        .compactMap { $0 }
        .joined(separator: joiner)
}

private func counted(_ count: Int, _ noun: String) -> String {
    "\(count) \(count == 1 ? noun : noun + "s")"
}
