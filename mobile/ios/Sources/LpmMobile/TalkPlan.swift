import Foundation

/// Where a Talk plan starts its agent: in a new copy of the project, in a new
/// worktree of it, or in the project itself.
enum TalkPlace: String {
    case copy, worktree, here
}

/// A new agent with a task, a prompt for an agent already open in a tab,
/// services and actions run in order, or two to four of those run in order.
enum TalkKind: String {
    case agent, send, steps, parts

    /// The line over a part of a plan of several.
    var partTitle: String {
        switch self {
        case .agent: return "New agent"
        case .send: return "Message"
        case .steps: return "Services"
        case .parts: return ""
        }
    }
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
    var services: [String]
    let action: String
    /// The action's button label.
    let label: String
    /// The command the action runs, as the Mac's config has it, or that it opens a page.
    var cmd = ""
    var opensPage = false

    init(verb: TalkVerb, project: String, services: [String] = [], action: String = "", label: String = "") {
        self.verb = verb
        self.project = project
        self.services = services
        self.action = action
        self.label = label
    }

    init?(_ o: [String: Any]) {
        guard let verb = (o["do"] as? String).flatMap(TalkVerb.init) else { return nil }
        self.verb = verb
        project = o["project"] as? String ?? ""
        services = o["services"] as? [String] ?? []
        action = o["action"] as? String ?? ""
        label = o["label"] as? String ?? ""
        cmd = o["cmd"] as? String ?? ""
        opensPage = o["page"] as? Bool ?? false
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
    /// The copy's or worktree's name; empty takes the Mac's default.
    var label: String
    /// A send plan's tab key.
    var tab: String
    var when: TalkWhen
    /// Epoch milliseconds, for `when == .at`.
    var at: Int64
    var repeats: TalkRepeat
    var steps: [TalkStep]
    /// A new agent's model and effort level, "" for the agent's defaults.
    var model: String
    var effort: String
    /// A plan of several: its plans, in the order they run.
    var parts: [TalkPlan]
    /// A part's own projects it could mean, when it names none.
    var candidates: [String]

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
        model = o["model"] as? String ?? ""
        effort = o["effort"] as? String ?? ""
        parts = (o["parts"] as? [[String: Any]] ?? []).compactMap(TalkPlan.init)
        candidates = o["candidates"] as? [String] ?? []
    }

    /// The optional fields are left out when empty, as the Mac sends them.
    var json: [String: Any] {
        var o: [String: Any] = [
            "kind": kind.rawValue, "project": project, "where": place.rawValue, "agent": agent,
            "prompt": prompt, "label": label, "tab": tab, "when": when.rawValue, "at": at,
            "repeat": repeats.rawValue, "steps": steps.map(\.json),
        ]
        if !model.isEmpty { o["model"] = model }
        if !effort.isEmpty { o["effort"] = effort }
        if !parts.isEmpty { o["parts"] = parts.map(\.json) }
        if !candidates.isEmpty { o["candidates"] = candidates }
        return o
    }

    /// Approve waits for what the plan acts on and something to tell the agent.
    var canRun: Bool {
        let told = !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        switch kind {
        case .agent: return !project.isEmpty && told
        case .send: return !tab.isEmpty && told
        case .steps: return !steps.isEmpty
        case .parts: return !parts.isEmpty && parts.allSatisfy(\.canRun)
        }
    }

    /// Saved as an automation (a new agent) or left in Send later (a message).
    var later: Bool { (kind == .agent || kind == .send) && when == .at }

    /// As sent: prompts trimmed, a part's too.
    var trimmed: TalkPlan {
        var plan = self
        plan.prompt = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        plan.parts = parts.map(\.trimmed)
        return plan
    }

    private var steppedCount: Int {
        switch kind {
        case .agent: return (place == .here ? 2 : 3) + (later ? 1 : 0)
        case .send: return 3
        case .steps: return steps.count
        case .parts: return parts.map(\.steppedCount).reduce(0, +)
        }
    }

    var stepCount: String {
        let n = steppedCount
        return n == 1 ? "1 step" : "\(n) steps"
    }

    var title: String { kind == .parts ? "Run these \(parts.count) things?" : "Run this plan?" }

    /// A part dropped from a plan of several; one left becomes the plan, its own
    /// candidates the plan's.
    func dropping(part index: Int) -> (plan: TalkPlan, candidates: [String]?) {
        guard kind == .parts, parts.indices.contains(index) else { return (self, nil) }
        var plan = self
        plan.parts.remove(at: index)
        guard plan.parts.count == 1, var only = plan.parts.first else { return (plan, nil) }
        let candidates = only.candidates
        only.candidates = []
        return (only, candidates)
    }

    /// A picked agent keeps the model and level only where it offers them, as New Tab does.
    mutating func pickAgent(_ id: String, among agents: [AgentOption]) {
        choose(agent: id, model: model, among: agents)
    }

    /// A picked model keeps the level where it takes it.
    mutating func pickModel(_ value: String, among agents: [AgentOption]) {
        choose(agent: agent, model: value, among: agents)
    }

    private mutating func choose(agent id: String, model value: String, among agents: [AgentOption]) {
        let pick = agents.first { $0.id == id }.map { NewTabPick(agent: id).choosing(model: value, effort: effort, in: $0) }
        agent = id
        model = pick?.model ?? ""
        effort = pick?.effort ?? ""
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

/// What the Mac answered a question with ("what's running?"): nothing to approve.
struct TalkAnswer: Equatable {
    let title: String
    let lines: [String]
    /// The words to read aloud.
    let say: String

    init?(_ o: [String: Any]) {
        guard let title = o["title"] as? String else { return nil }
        self.title = title
        lines = o["lines"] as? [String] ?? []
        say = o["say"] as? String ?? title
    }
}

/// One `talkPlan` reply: the plan, an answer, or why there is neither. `unsupported`
/// marks a request a plan can't carry out, as opposed to a failure worth another try.
struct TalkPlanReply {
    let reqId: String
    let plan: TalkPlan?
    let answer: TalkAnswer?
    let candidates: [String]
    /// The agents' tabs open on the Mac, which a send plan may be changed to.
    let tabs: [TalkTab]
    let error: String
    let unsupported: Bool

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        plan = ok ? (o["plan"] as? [String: Any]).flatMap(TalkPlan.init) : nil
        answer = ok && plan == nil ? (o["answer"] as? [String: Any]).flatMap(TalkAnswer.init) : nil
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

/// What the phone has open when Talk asks: "here" and "this agent" mean these.
struct TalkFocus: Equatable {
    var project = ""
    var tab = ""
}

extension Wire {
    /// Every kind of plan this phone shows besides an agent started now.
    static let talkCan = ["send", "steps", "when", "parts", "answer", "model"]
    /// What lpm Link on the Watch shows: no plans of several, models or changes.
    static let watchTalkCan = ["send", "steps", "when", "answer"]

    static func talkPlan(reqId: String, text: String, can: [String] = talkCan, focus: TalkFocus? = nil,
                         current: TalkPlan? = nil) -> String {
        var o: [String: Any] = ["t": "talkPlan", "reqId": reqId, "text": text, "can": can]
        if let focus { o["focus"] = ["project": focus.project, "tab": focus.tab] }
        if let current { o["current"] = current.json }
        return json(o)
    }
    static func talkRun(reqId: String, plan: TalkPlan) -> String {
        json(["t": "talkRun", "reqId": reqId, "plan": plan.json])
    }
}
