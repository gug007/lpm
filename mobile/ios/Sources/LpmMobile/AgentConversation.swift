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
    }

    let id: String
    let kind: Kind
    /// When the agent wrote it, from Macs that say.
    let at: Date?
    /// On an answer: the pictures and videos it names that are files on the Mac.
    let media: [ConversationMedia]

    var tool: ConversationTool? {
        if case .tool(let tool) = kind { return tool }
        return nil
    }

    var isPrompt: Bool {
        if case .prompt = kind { return true }
        return false
    }

    var prompt: String? {
        if case .prompt(let text, _) = kind { return text }
        return nil
    }

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        at = (o["at"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
        media = (o["media"] as? [[String: Any]] ?? []).compactMap(ConversationMedia.init)
        let text = o["text"] as? String ?? ""
        switch o["kind"] as? String {
        case "prompt": kind = .prompt(text: text, images: o["images"] as? Int ?? 0)
        case "text": kind = .text(text)
        case "tool": kind = .tool(ConversationTool(o))
        case "notice": kind = .notice(text, ConversationNoticeKind(o["notice"] as? String, text: text))
        default: return nil
        }
    }
}

/// A picture or video an answer names (PROTOCOL.md, An agent's conversation),
/// fetched off the Mac with `fileChunk` as it shows.
struct ConversationMedia: Equatable, Identifiable {
    enum Kind: String { case image, video }

    let path: String
    let kind: Kind
    /// lpm made it, so it shows above the answer's words rather than small under them.
    let made: Bool
    let width: Int?
    let height: Int?
    /// A video's length, in seconds.
    let duration: Double?
    let poster: String?

    var id: String { path }
    var name: String { (path as NSString).lastPathComponent }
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
        made = o["made"] as? Bool ?? false
        width = (o["width"] as? NSNumber)?.intValue
        height = (o["height"] as? NSNumber)?.intValue
        duration = (o["duration"] as? NSNumber)?.doubleValue
        poster = o["poster"] as? String
    }

    /// What an answer in pieces shows: lpm's work above the words, the rest under
    /// them, each file once.
    static func placed(_ items: [ConversationItem]) -> (made: [ConversationMedia], named: [ConversationMedia]) {
        var seen = Set<String>()
        let all = items.flatMap(\.media).filter { seen.insert($0.path).inserted }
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
    /// On a thought ("Thought for 31s"): its words, when the transcript kept them.
    let thinking: String

    /// Reading or searching: a run of these folds into one line.
    var isLookup: Bool { what == "read" || what == "search" }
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
        thinking = o["thinking"] as? String ?? ""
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
    let now: String

    init(_ o: [String: Any]) {
        kind = o["kind"] as? String ?? ""
        took = (o["took"] as? NSNumber)?.doubleValue
        steps = (o["steps"] as? NSNumber)?.intValue
        report = o["report"] as? String ?? ""
        now = o["now"] as? String ?? ""
    }
}

/// What a tool call was given or what came back, under its opened line.
struct ConversationPart: Equatable {
    enum Style: String { case code, diff, markdown }

    let label: String
    let style: Style
    let text: String

    init(_ o: [String: Any]) {
        label = o["label"] as? String ?? ""
        style = Style(rawValue: o["style"] as? String ?? "") ?? .code
        text = o["text"] as? String ?? ""
    }
}

/// What the Mac pushes of a watched conversation.
struct ConversationUpdate {
    let id: String
    /// The newest entries rather than what changed since.
    let reset: Bool
    let items: [ConversationItem]
    let more: Bool
    let error: String?

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        reset = o["reset"] as? Bool ?? false
        items = (o["items"] as? [[String: Any]] ?? []).compactMap(ConversationItem.init)
        more = o["more"] as? Bool ?? false
        error = o["ok"] as? Bool == true
            ? nil : (o["error"] as? String ?? "Couldn't read the conversation.")
    }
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

extension Wire {
    static func conversationWatch(id: String, project: String) -> String {
        json(["t": "conversationWatch", "id": id, "project": project])
    }
    static func conversationUnwatch(id: String) -> String {
        json(["t": "conversationUnwatch", "id": id])
    }
    static func conversationPage(id: String, project: String, before: String, reqId: String) -> String {
        json(["t": "conversationPage", "id": id, "project": project, "before": before, "reqId": reqId])
    }
    static func conversationDetail(id: String, project: String, item: String, reqId: String) -> String {
        json(["t": "conversationDetail", "id": id, "project": project, "item": item, "reqId": reqId])
    }
    static func conversationImage(id: String, project: String, item: String, index: Int, reqId: String) -> String {
        json(["t": "conversationImage", "id": id, "project": project, "item": item, "index": index, "reqId": reqId])
    }
}
