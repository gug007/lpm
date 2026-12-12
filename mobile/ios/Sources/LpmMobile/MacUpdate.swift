import Foundation

/// The lpm release a Mac runs, from its `paired` and `ready` frames.
struct MacBuild: Equatable {
    var version: String
    /// Only a release build on macOS replaces itself, so only then can this
    /// iPhone update it.
    var selfUpdate: Bool

    init?(_ o: [String: Any]) {
        guard let version = o["version"] as? String, !version.isEmpty else { return nil }
        self.version = version
        selfUpdate = o["selfUpdate"] as? Bool ?? false
    }
}

/// Where an install on the Mac stands. Always the whole state, never a delta.
struct MacUpdateStep: Equatable {
    enum Phase: String {
        case idle, checking, downloading, installing
    }

    var phase: Phase
    /// Whole percent while downloading; -1 until the size is known.
    var progress: Int

    init(_ o: [String: Any]) {
        phase = Phase(rawValue: o["phase"] as? String ?? "") ?? .idle
        progress = o["progress"] as? Int ?? -1
    }
}

/// The `updateCheck` reply: the newest release, and the install running now.
/// A failed check still says what the Mac is doing.
struct MacUpdateCheck {
    var currentVersion: String?
    var latestVersion: String?
    var updateAvailable: Bool
    var error: String?
    var step: MacUpdateStep
    /// The Mac's agents keep running through the restart an update ends in.
    var keepsAgents: Bool
    /// What that restart would do now; nil from a Mac that predates it.
    var restart: RestartImpact?
    var scheduled: ScheduledUpdate?
    var landed: LandedUpdate?

    init(_ o: [String: Any]) {
        let ok = o["ok"] as? Bool ?? false
        error = ok ? nil : o["error"] as? String ?? "The check didn't go through."
        currentVersion = ok ? o["currentVersion"] as? String : nil
        latestVersion = ok ? o["latestVersion"] as? String : nil
        updateAvailable = ok && (o["updateAvail"] as? Bool ?? false)
        step = MacUpdateStep(o)
        keepsAgents = o["keepsAgents"] as? Bool ?? false
        restart = RestartImpact(o["restart"])
        scheduled = ScheduledUpdate(o["scheduled"])
        landed = LandedUpdate(o["landed"])
    }
}

/// What the restart an update ends in would do to the work running on the Mac.
struct RestartImpact: Equatable {
    /// Agents mid-turn and other programs (an editor, ssh, a test run) in
    /// terminals lpm runs itself: the restart stops them.
    struct Stop: Equatable {
        var project: String
        var name: String
        var agents: Int
        var terminals: Int
    }

    /// A background action running, which runs inside lpm and ends with it.
    struct Wait: Equatable {
        var project: String
        var name: String
        /// The action's name, swapped for its label once read.
        var action: String
    }

    /// Agents mid-turn in terminals the terminal host runs: they carry on.
    var keeps = 0
    var stops: [Stop] = []
    var waits: [Wait] = []
    /// New terminals start in the host, so what stops is in older ones; false
    /// when “Keep agents running when lpm quits” is off.
    var hosting = true
}

extension RestartImpact {
    init?(_ value: Any?) {
        guard let o = value as? [String: Any] else { return nil }
        keeps = o["keeps"] as? Int ?? 0
        stops = (o["stops"] as? [[String: Any]] ?? []).map {
            Stop(project: $0["project"] as? String ?? "", name: $0["name"] as? String ?? "",
                 agents: $0["agents"] as? Int ?? 0, terminals: $0["terminals"] as? Int ?? 0)
        }
        waits = (o["waits"] as? [[String: Any]] ?? []).map {
            Wait(project: $0["project"] as? String ?? "", name: $0["name"] as? String ?? "",
                 action: $0["action"] as? String ?? "")
        }
        hosting = o["hosting"] as? Bool ?? true
    }
}

/// The install waiting on the Mac for its work to finish.
struct ScheduledUpdate: Equatable {
    var version: String
    var stable = true
    /// "1 agent in api; 1 action in web"; empty once nothing holds it.
    var waiting = ""
}

extension ScheduledUpdate {
    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let version = o["version"] as? String else { return nil }
        self.init(version: version, stable: o["stable"] as? Bool ?? true, waiting: o["waiting"] as? String ?? "")
    }
}

/// The update lpm on the Mac came back from, told for ten minutes after.
struct LandedUpdate: Equatable {
    /// What the restart did to the work running then, when lpm installed the
    /// update itself.
    struct Outcome: Equatable {
        var kept = 0
        var stopped = 0
        var ended = 0
        var actions = 0
    }

    var from: String
    var to: String
    var restart: Outcome?

    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let to = o["to"] as? String else { return nil }
        from = o["from"] as? String ?? ""
        self.to = to
        restart = (o["restart"] as? [String: Any]).map {
            Outcome(kept: $0["kept"] as? Int ?? 0, stopped: $0["stopped"] as? Int ?? 0,
                    ended: $0["ended"] as? Int ?? 0, actions: $0["actions"] as? Int ?? 0)
        }
    }
}

/// A project where agents are mid-task, which the restart an update ends in
/// would cut off.
struct BusyAgentPlace: Identifiable, Equatable {
    var id: String
    var label: String
    var count: Int
}

func busyAgentPlaces(_ projects: [Project]) -> [BusyAgentPlace] {
    projects.compactMap { project in
        let count = project.busyAgents()
        return count > 0 ? BusyAgentPlace(id: project.name, label: project.label, count: count) : nil
    }
}
