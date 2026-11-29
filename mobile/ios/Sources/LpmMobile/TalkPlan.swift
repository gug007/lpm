import Foundation

/// Where a Talk plan starts its agent: in a new copy of the project, in a new
/// worktree of it, or in the project itself.
enum TalkPlace: String {
    case copy, worktree, here
}

/// A new agent with a task, a prompt for an agent already open in a tab, or
/// services and actions run in order.
enum TalkKind: String {
    case agent, send, steps
}

/// When a plan runs: now, once the tab's agent finishes its turn, or at `at`.
enum TalkWhen: String {
    case now, done, at
}

/// A new agent's plan run again: "" for once.
enum TalkRepeat: String {
    case once = "", daily, weekdays, weekly
}

enum TalkVerb: String, CaseIterable {
    case start, stop, restart, action

    var title: String {
        switch self {
        case .start: return "Start"
        case .stop: return "Stop"
        case .restart: return "Restart"
        case .action: return "Run"
        }
    }

    var icon: String {
        switch self {
        case .start: return "play"
        case .stop: return "stop"
        case .restart: return "arrow.clockwise"
        case .action: return "bolt"
        }
    }

    static let serviceVerbs: [TalkVerb] = [.start, .stop, .restart]
}

/// One step of a steps plan. Empty `services` means every service the project has.
struct TalkStep: Equatable {
    var verb: TalkVerb
    let project: String
    let services: [String]
    let action: String
    /// The action's button label.
    let label: String

    init?(_ o: [String: Any]) {
        guard let verb = (o["do"] as? String).flatMap(TalkVerb.init) else { return nil }
        self.verb = verb
        project = o["project"] as? String ?? ""
        services = o["services"] as? [String] ?? []
        action = o["action"] as? String ?? ""
        label = o["label"] as? String ?? ""
    }

    var json: [String: Any] {
        ["do": verb.rawValue, "project": project, "services": services, "action": action, "label": label]
    }
}

/// An agent's tab open on the Mac, which a send plan may go to.
struct TalkTab: Equatable, Identifiable {
    let key: String
    let project: String
    let label: String
    let agent: String

    var id: String { key }

    init(_ o: [String: Any]) {
        key = o["key"] as? String ?? ""
        project = o["project"] as? String ?? ""
        label = o["label"] as? String ?? ""
        agent = o["agent"] as? String ?? ""
    }
}

/// What the Mac made of one spoken or typed request (`talkPlan`). The phone may
/// change most of it and sends the whole plan back with `talkRun`. Only from a
/// Mac whose `features` has "talk"; one that predates the kinds sends an agent
/// plan that runs now.
struct TalkPlan: Equatable {
    let kind: TalkKind
    /// Empty when the Mac couldn't tell which project was meant.
    var project: String
    var place: TalkPlace
    var agent: String
    var prompt: String
    let label: String
    /// A send plan's tab key.
    var tab: String
    var when: TalkWhen
    /// Epoch milliseconds, for `when == .at`.
    var at: Int64
    var repeats: TalkRepeat
    var steps: [TalkStep]

    init?(_ o: [String: Any]) {
        guard let place = (o["where"] as? String).flatMap(TalkPlace.init) ?? (o["kind"] != nil ? .here : nil)
        else { return nil }
        self.place = place
        kind = (o["kind"] as? String).flatMap(TalkKind.init) ?? .agent
        project = o["project"] as? String ?? ""
        agent = o["agent"] as? String ?? ""
        prompt = o["prompt"] as? String ?? ""
        label = o["label"] as? String ?? ""
        tab = o["tab"] as? String ?? ""
        when = (o["when"] as? String).flatMap(TalkWhen.init) ?? .now
        at = (o["at"] as? NSNumber)?.int64Value ?? 0
        repeats = (o["repeat"] as? String).flatMap(TalkRepeat.init) ?? .once
        steps = (o["steps"] as? [[String: Any]] ?? []).compactMap(TalkStep.init)
    }

    var json: [String: Any] {
        ["kind": kind.rawValue, "project": project, "where": place.rawValue, "agent": agent,
         "prompt": prompt, "label": label, "tab": tab, "when": when.rawValue, "at": at,
         "repeat": repeats.rawValue, "steps": steps.map(\.json)]
    }

    /// Approve waits for what the plan acts on and something to tell the agent.
    var canRun: Bool {
        let told = !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        switch kind {
        case .agent: return !project.isEmpty && told
        case .send: return !tab.isEmpty && told
        case .steps: return !steps.isEmpty
        }
    }

    /// Saved as an automation (a new agent) or left in Send later (a message).
    var later: Bool { kind != .steps && when == .at }

    var stepCount: String {
        let n: Int
        switch kind {
        case .agent: n = (place == .here ? 2 : 3) + (later ? 1 : 0)
        case .send: n = 3
        case .steps: n = steps.count
        }
        return n == 1 ? "1 step" : "\(n) steps"
    }

    var placeTitle: String {
        switch place {
        case .copy: return "Duplicate"
        case .worktree: return "Worktree"
        case .here: return "In"
        }
    }

    /// The Start row: the agent, and where it starts when that isn't the project itself.
    func startLine(agent label: String) -> String {
        switch place {
        case .copy: return "\(label), in the copy"
        case .worktree: return "\(label), in the worktree"
        case .here: return label
        }
    }
}

/// One `talkPlan` reply: the plan, or why there is none. `unsupported` marks a
/// request a plan can't carry out, as opposed to a failure worth another try.
struct TalkPlanReply {
    let reqId: String
    let plan: TalkPlan?
    let candidates: [String]
    /// The agents' tabs open on the Mac, which a send plan may be changed to.
    let tabs: [TalkTab]
    let error: String
    let unsupported: Bool

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        plan = ok ? (o["plan"] as? [String: Any]).flatMap(TalkPlan.init) : nil
        candidates = o["candidates"] as? [String] ?? []
        tabs = (o["tabs"] as? [[String: Any]] ?? []).map(TalkTab.init).filter { !$0.key.isEmpty }
        error = o["error"] as? String ?? "The Mac couldn't do it."
        unsupported = !ok && o["unsupported"] as? Bool == true
    }
}

/// One `talkRun` reply. `error` is nil once the Mac has started the plan.
struct TalkRunReply {
    let reqId: String
    let error: String?

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        error = o["ok"] as? Bool == true ? nil : (o["error"] as? String ?? "The Mac couldn't do it.")
    }
}

extension Wire {
    /// Every kind of plan this phone shows besides an agent started now.
    static let talkCan = ["send", "steps", "when"]

    static func talkPlan(reqId: String, text: String) -> String {
        json(["t": "talkPlan", "reqId": reqId, "text": text, "can": talkCan])
    }
    static func talkRun(reqId: String, plan: TalkPlan) -> String {
        json(["t": "talkRun", "reqId": reqId, "plan": plan.json])
    }
}
