import Foundation

/// One entry of an agent tab's conversation, as the Mac reads it from the
/// transcript the agent keeps (PROTOCOL.md, An agent's conversation). `id` stays
/// the same while the entry changes: a tool call that finishes.
struct ConversationItem: Identifiable, Equatable {
    enum Kind: Equatable {
        case prompt(text: String, images: Int)
        case text(String)
        case tool(ConversationTool)
        case notice(String, ConversationNoticeKind?)
        /// What teammates sent, delivered together.
        case teammate([ConversationTeammateMessage])
    }

    let id: String
    private(set) var kind: Kind
    /// When the agent wrote it, from Macs that say.
    let at: Date?
    /// On an answer: the pictures and videos it names that are files on the Mac.
    let media: [ConversationMedia]
    /// On an entry that starts a turn: the model and level that answered it, and the
    /// tokens its replies used.
    let turn: ConversationTurnStats?
    /// On a prompt lpm typed in: where it came from.
    let origin: PromptOrigin?
    /// On a prompt: lpm's copy of the files from as its turn started, which undoing
    /// the turn names. Nil when lpm has none, once the turn is undone, or from older Macs.
    let checkpoint: String?
    /// On a prompt: the files of its turn undone one by one or with the whole turn, as its edits name them.
    let undoneFiles: [String]
    /// On a failed request a plan's limit stopped: the agent went on by itself once it reset.
    let resumed: Bool
    /// On a prompt too long for the list: its text is only the start, ending in "…".
    let cut: Bool
    /// What a cut one that ended inside a block draws as until the rest is read.
    let closed: String?
    /// The Mac's mark of what it says, from Macs that keep older entries current (ConversationKept).
    let mark: String?

    var tool: ConversationTool? {
        if case .tool(let tool) = kind { return tool }
        return nil
    }

    var isPrompt: Bool {
        if case .prompt = kind { return true }
        return false
    }

    var isText: Bool {
        if case .text = kind { return true }
        return false
    }

    /// A turn starts at it: what the person asked, what teammates sent, or the notice
    /// that work the agent sent to the background is over, which the agent takes up on
    /// its own.
    var startsTurn: Bool {
        switch kind {
        case .prompt, .teammate, .notice(_, .background?): return true
        default: return false
        }
    }

    var prompt: String? {
        if case .prompt(let text, _) = kind { return text }
        return nil
    }

    /// Whether it's the prompt that said `sent`.
    func says(_ sent: String) -> Bool {
        guard let shown = prompt?.trimmingCharacters(in: .whitespacesAndNewlines) else { return false }
        return cut ? sentWords(sent).hasPrefix(sentWords(String(shown.dropLast()))) : sentWords(sent) == sentWords(shown)
    }

    /// The same call, marked `retried`, `gotPast` or `sharesName`.
    func marked(_ mark: WritableKeyPath<ConversationTool, Bool>) -> ConversationItem {
        guard case .tool(var tool) = kind else { return self }
        tool[keyPath: mark] = true
        var item = self
        item.kind = .tool(tool)
        return item
    }

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        at = (o["at"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
        media = (o["media"] as? [[String: Any]] ?? []).compactMap(ConversationMedia.init)
        turn = (o["turn"] as? [String: Any]).map(ConversationTurnStats.init)
        origin = PromptOrigin(o["origin"] as? [String: Any])
        checkpoint = (o["checkpoint"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        undoneFiles = o["undoneFiles"] as? [String] ?? []
        resumed = o["resumed"] as? Bool ?? false
        cut = o["cut"] as? Bool ?? false
        mark = o["v"] as? String
        let text = o["text"] as? String ?? ""
        closed = cut ? PromptPieces.closeCut(text) : nil
        switch o["kind"] as? String {
        case "prompt": kind = .prompt(text: text, images: o["images"] as? Int ?? 0)
        case "text": kind = .text(text)
        case "tool": kind = .tool(ConversationTool(o))
        case "notice": kind = .notice(text, ConversationNoticeKind(o["notice"] as? String, text: text))
        case "teammate":
            let messages = (o["messages"] as? [[String: Any]] ?? []).map(ConversationTeammateMessage.init)
            guard !messages.isEmpty else { return nil }
            kind = .teammate(messages)
        default: return nil
        }
    }
}

/// A picture, video or sound an answer names (PROTOCOL.md, An agent's conversation),
/// fetched off the Mac with `fileChunk` as it shows.
struct ConversationMedia: Equatable, Identifiable {
    enum Kind: String { case image, video, audio }

    let path: String
    let kind: Kind
    /// When the file was last written, in epoch ms: one written again at the same path is
    /// another. Nil from a Mac that doesn't say.
    let version: Int?
    /// lpm made it, so it shows large under the answer's words rather than small.
    let made: Bool
    let width: Int?
    let height: Int?
    /// A sound lpm made that isn't on the Mac anymore.
    let gone: Bool
    /// A video's or a sound's length, in seconds.
    let duration: Double?
    let poster: String?

    var id: String { path }
    /// The path's last part, which `\` splits too on Windows.
    var name: String {
        let windows = path.hasPrefix("\\\\") || path.range(of: "^[A-Za-z]:[\\\\/]", options: .regularExpression) != nil
        return path.split { $0 == "/" || windows && $0 == "\\" }.last.map(String.init) ?? path
    }
    /// Width over height; nil until the Mac says.
    var aspect: CGFloat? {
        guard let width, let height, width > 0, height > 0 else { return nil }
        return CGFloat(width) / CGFloat(height)
    }

    init?(_ o: [String: Any]) {
        guard let path = o["path"] as? String, !path.isEmpty,
              let kind = Kind(rawValue: o["kind"] as? String ?? "") else { return nil }
        self.path = path
        self.kind = kind
        version = (o["version"] as? NSNumber)?.intValue
        made = o["made"] as? Bool ?? false
        gone = o["gone"] as? Bool ?? false
        width = (o["width"] as? NSNumber)?.intValue
        height = (o["height"] as? NSNumber)?.intValue
        duration = (o["duration"] as? NSNumber)?.doubleValue
        poster = o["poster"] as? String
    }

    /// What an answer in pieces shows: lpm's work large under the words, the rest
    /// small, each file once, as it was last written.
    static func placed(_ items: [ConversationItem]) -> (made: [ConversationMedia], named: [ConversationMedia]) {
        var all: [ConversationMedia] = []
        for media in items.flatMap(\.media) {
            if let at = all.firstIndex(where: { $0.path == media.path }) {
                if media.version ?? 0 > all[at].version ?? 0 { all[at] = media }
            } else {
                all.append(media)
            }
        }
        return (all.filter(\.made), all.filter { !$0.made })
    }
}

/// One thing the agent did, worded by the Mac to read as a line.
struct ConversationTool: Equatable {
    enum State: String { case running, done, failed }

    let what: String
    let verb: String
    /// While it runs: what `verb` becomes once it's over ("Ran").
    let past: String
    let subject: String
    /// The subject is a name or a command rather than words.
    let code: Bool
    /// The file it was about, to open.
    let path: String
    let added: Int?
    let removed: Int?
    let note: String
    let state: State
    /// On a to-do update: the whole list after it.
    let todos: [ConversationTodo]?
    /// On a subagent's call.
    let agent: ConversationAgentRun?
    /// On a command still running: the last lines it printed.
    let tail: [String]?
    /// On a command still running whose subject is what the agent said it's for: the
    /// command, on one line.
    let command: String
    /// On a command that's over: how long it ran, in seconds.
    let took: Int?
    /// On a command still running: when it began to, after a wait for its approval.
    let began: Date?
    /// On a thought ("Thought for 31s"): its words, when the transcript kept them.
    let thinking: String
    /// The web page it made or changed, to open: an artifact Claude published.
    let link: String
    /// On a plan put up for approval: the plan, as the Markdown the agent wrote.
    let plan: String?
    /// On a failed call: a later run of the same step in its turn passed, so it draws
    /// as tried again rather than as a failure. The phone works it out; the Mac doesn't say.
    var retried = false
    /// On a failed call that wasn't: another step of its turn worked after it.
    var gotPast = false
    /// On an edit: its turn edited another file of the same name.
    var sharesName = false

    /// Reading or searching: a run of these folds into one line.
    var isLookup: Bool { what == "read" || what == "search" }
    /// A command that's over: a run of these folds into one line.
    var isCommand: Bool { what == "run" && state != .running }
    var isThought: Bool { what == "think" }

    init(_ o: [String: Any]) {
        what = o["what"] as? String ?? ""
        verb = o["verb"] as? String ?? ""
        past = o["past"] as? String ?? ""
        subject = o["subject"] as? String ?? ""
        code = o["code"] as? Bool ?? false
        path = o["path"] as? String ?? ""
        added = o["added"] as? Int
        removed = o["removed"] as? Int
        note = o["note"] as? String ?? ""
        state = State(rawValue: o["state"] as? String ?? "") ?? .done
        todos = (o["todos"] as? [Any]).map { $0.compactMap { ($0 as? [String: Any]).map(ConversationTodo.init) } }
        agent = (o["agent"] as? [String: Any]).map(ConversationAgentRun.init)
        tail = o["tail"] as? [String]
        command = o["command"] as? String ?? ""
        took = (o["took"] as? NSNumber)?.intValue
        began = (o["began"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
        thinking = o["thinking"] as? String ?? ""
        link = o["link"] as? String ?? ""
        plan = o["plan"] as? String
    }
}

/// One line of an agent's to-do list.
struct ConversationTodo: Equatable {
    enum State: String { case pending, active, done }

    let text: String
    let state: State

    init(text: String, state: State) {
        self.text = text
        self.state = state
    }

    init(_ o: [String: Any]) {
        text = o["text"] as? String ?? ""
        state = State(rawValue: o["state"] as? String ?? "") ?? .pending
    }
}

/// A subagent's run: its kind ("Explore"), and once it's back, how long it took,
/// how many steps it took, and the start of its report as markdown. While it
/// works, the steps it has taken so far and the newest ("Searching retry").
struct ConversationAgentRun: Equatable {
    let kind: String
    let took: TimeInterval?
    let steps: Int?
    let report: String
    /// The report in a line, for its row.
    let gist: String
    let now: String
    /// How big its context is: what its newest turn read and wrote.
    let tokens: Int?
    /// Its own transcript says it's over, before the session heard back from it.
    let ended: Bool
    /// It's over only because it went quiet: cut off, so it reported nothing.
    let quiet: Bool

    init(_ o: [String: Any]) {
        kind = o["kind"] as? String ?? ""
        took = (o["took"] as? NSNumber)?.doubleValue
        steps = (o["steps"] as? NSNumber)?.intValue
        report = o["report"] as? String ?? ""
        gist = ReportGist.firstSentence(report)
        now = o["now"] as? String ?? ""
        tokens = (o["tokens"] as? NSNumber)?.intValue
        ended = o["ended"] as? Bool ?? false
        quiet = o["quiet"] as? Bool ?? false
    }

    /// "3m 5s", once it's back.
    var tookText: String? { took.map { formatDuration(Int($0.rounded())) } }

    /// "Explore" for the kind "explore"; nil for none.
    var kindName: String? { kind.isEmpty ? nil : kind.prefix(1).uppercased() + kind.dropFirst() }

    /// The kind of a workflow Claude ran: one line for all of its agents, each with
    /// a chat of its own, and none of its own (desktop agentsTray.ts).
    static let workflow = "workflow"

    /// Its own chat can open in place of main's.
    var hasChat: Bool { kind != Self.workflow }
}

extension ConversationTool {
    /// How long a subagent took, or while it works, how long it has been at it by
    /// `date` since `start`: "Running" with no start, "Stopped" when left running.
    func agentTime(since start: Date?, running: Bool, at date: Date = .now) -> String? {
        if running { return start.map { formatDuration(max(0, Int(date.timeIntervalSince($0)))) } ?? "Running" }
        if agentState == .running { return "Stopped" }
        return agent?.tookText
    }

    /// "Explore agent · 3m 5s · 31 steps", the time counted up to `date` while it works.
    func agentMeta(since start: Date?, running: Bool, at date: Date = .now) -> String {
        let what = agent?.kind == ConversationAgentRun.workflow ? "Workflow" : agent?.kindName.map { "\($0) agent" }
        var parts = [what ?? "Agent"]
        if let time = agentTime(since: start, running: running, at: date) { parts.append(time) }
        if let steps = agent?.steps { parts.append(conversationCount(steps, "step", "steps")) }
        return parts.joined(separator: " · ")
    }
}

/// What the Mac pushes of a watched conversation.
struct ConversationUpdate {
    let id: String
    /// The subagent whose own conversation it is, when it's one's.
    let agent: String?
    /// The newest entries rather than what changed since.
    let reset: Bool
    let items: [ConversationItem]
    let more: Bool
    /// How full the agent's context window is, when the frame says.
    let usage: ConversationUsage?
    /// What holds the agent up now; nothing does when a frame doesn't say.
    let held: ConversationHeld?
    /// The mode the agent is in; the Mac can't tell when a frame doesn't say.
    let mode: ConversationMode?
    /// The messages pinned, on a whole list and whenever they change; nil otherwise, and
    /// always from a Mac that can't keep them.
    let pins: [ConversationPin]?
    /// The videos made of its answers, said as `pins` is.
    let videos: [AnswerVideo]?
    /// Why none can be made, on a whole list from a Mac that can't make any.
    let videosOff: String?
    /// The videos its own agent makes, whole whenever one moves on; nil otherwise.
    let agentVideos: [AgentVideo]?
    let error: String?

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        agent = (o["agent"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        reset = o["reset"] as? Bool ?? false
        items = (o["items"] as? [[String: Any]] ?? []).compactMap(ConversationItem.init)
        more = o["more"] as? Bool ?? false
        usage = (o["usage"] as? [String: Any]).flatMap(ConversationUsage.init)
        held = ConversationHeld(o["held"] as? [String: Any])
        mode = ConversationMode(o["mode"] as? [String: Any])
        pins = ConversationPin.list(o["pins"])
        videos = AnswerVideo.list(o["videos"])
        videosOff = o["videosOff"] as? String
        agentVideos = AgentVideo.list(o["agentVideos"])
        error = o["ok"] as? Bool == true
            ? nil : (o["error"] as? String ?? "Couldn't read the conversation.")
    }

    /// Its conversation's key in the store, as `AnswerSource.key`.
    var key: String { AnswerSource.key(terminal: id, agent: agent) }
}

/// The entries before one, oldest first.
struct ConversationPage {
    let items: [ConversationItem]
    let more: Bool

    init(_ o: [String: Any]) {
        items = (o["items"] as? [[String: Any]] ?? []).compactMap(ConversationItem.init)
        more = o["more"] as? Bool ?? false
    }
}

/// A subagent's own conversation goes by the call that sent it off, under `agent`.
extension Wire {
    private static func named(_ o: [String: Any], _ agent: String?) -> String {
        var o = o
        if let agent { o["agent"] = agent }
        return json(o)
    }
    static func conversationWatch(id: String, project: String, agent: String? = nil) -> String {
        named(["t": "conversationWatch", "id": id, "project": project], agent)
    }
    static func conversationUnwatch(id: String, agent: String? = nil) -> String {
        named(["t": "conversationUnwatch", "id": id], agent)
    }
    static func conversationKept(id: String, _ kept: ConversationKept, agent: String? = nil) -> String {
        named(["t": "conversationKept", "id": id, "from": kept.from, "before": kept.before, "marks": kept.marks], agent)
    }
    /// Back from `before` to the entry `until` when it's given, else the few before it.
    static func conversationPage(id: String, project: String, before: String, until: String? = nil, reqId: String,
                                 agent: String? = nil) -> String {
        var o: [String: Any] = ["t": "conversationPage", "id": id, "project": project, "before": before, "reqId": reqId]
        if let until { o["until"] = until }
        return named(o, agent)
    }
    static func conversationPin(id: String, project: String, item: String, at: Date?, text: String,
                                reqId: String) -> String {
        var o: [String: Any] = ["t": "conversationPin", "id": id, "project": project, "item": item, "text": text,
                                "reqId": reqId]
        if let at { o["at"] = Int((at.timeIntervalSince1970 * 1000).rounded()) }
        return named(o, nil)
    }
    static func conversationUnpin(id: String, project: String, item: String, reqId: String) -> String {
        named(["t": "conversationUnpin", "id": id, "project": project, "item": item, "reqId": reqId], nil)
    }
    /// `whole` asks for every part uncut.
    static func conversationDetail(id: String, project: String, item: String, whole: Bool = false, reqId: String,
                                   agent: String? = nil) -> String {
        var o: [String: Any] = ["t": "conversationDetail", "id": id, "project": project, "item": item, "reqId": reqId]
        if whole { o["whole"] = true }
        return named(o, agent)
    }
    static func conversationImage(id: String, project: String, item: String, index: Int, reqId: String,
                                  agent: String? = nil) -> String {
        named(["t": "conversationImage", "id": id, "project": project, "item": item, "index": index,
               "reqId": reqId], agent)
    }
}
