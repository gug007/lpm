import Foundation

/// What runs in a plain terminal, as the Mac's `terminalRun` frame gives it.
struct TerminalRun: Equatable {
    /// Tells this command from the next one typed in the same terminal.
    let run: String
    /// "npm test", or empty when the shell doesn't say.
    let name: String
    /// When it started, in Unix milliseconds, if the Mac saw it start.
    let startedAt: Int?

    init(run: String, name: String, startedAt: Int?) {
        self.run = run
        self.name = name
        self.startedAt = startedAt
    }

    init?(_ o: [String: Any]) {
        guard let run = o["run"] as? String, !run.isEmpty else { return nil }
        self.init(run: run, name: o["name"] as? String ?? "", startedAt: (o["startedAt"] as? NSNumber)?.intValue)
    }
}

/// A command or a background action the Mac tells this phone about when it ends.
struct TellWhenWait: Equatable {
    /// The terminal it runs in, or the background run's id: never alike.
    let id: String
    let project: String
    let name: String

    init(id: String, project: String, name: String) {
        self.id = id
        self.project = project
        self.name = name
    }

    init?(_ o: [String: Any]) {
        guard let id = Self.id(of: o) else { return nil }
        self.init(id: id, project: o["project"] as? String ?? "", name: o["name"] as? String ?? "")
    }

    static func id(of o: [String: Any]) -> String? {
        ["terminal", "runId"].lazy.compactMap { o[$0] as? String }.first { !$0.isEmpty }
    }
}

/// The Mac's answer to asking it to tell.
struct TellWhenAnswer: Equatable {
    let id: String
    /// How it went, when it was over by the time the tap arrived.
    let over: String?
    let error: String?

    init(_ o: [String: Any]) {
        id = TellWhenWait.id(of: o) ?? ""
        let ok = o["ok"] as? Bool ?? false
        over = ok && o["over"] as? Bool == true ? o["body"] as? String ?? "" : nil
        error = ok ? nil : o["error"] as? String ?? "The Mac couldn't do that."
    }
}

/// It's over, and how it went, in the Mac's own words.
struct TellWhenNews: Equatable {
    let id: String
    let project: String
    let title: String
    let body: String
    /// The terminal to open, while its tab is still there.
    let terminalId: String?

    init(_ o: [String: Any]) {
        id = TellWhenWait.id(of: o) ?? ""
        project = o["project"] as? String ?? ""
        title = o["title"] as? String ?? ""
        body = o["body"] as? String ?? ""
        terminalId = o["tab"] as? Bool == true ? o["terminal"] as? String : nil
    }
}

/// The Mac's frames about it.
enum TellWhenEvent: Equatable {
    case run(terminal: String, TerminalRun?)
    case waits([TellWhenWait])
    case answer(TellWhenAnswer)
    case news(TellWhenNews)

    init?(_ o: [String: Any]) {
        switch o["t"] as? String {
        case "terminalRun":
            self = .run(terminal: o["id"] as? String ?? "", (o["run"] as? [String: Any]).flatMap(TerminalRun.init))
        case "tellWhens":
            self = .waits((o["waits"] as? [[String: Any]] ?? []).compactMap(TellWhenWait.init))
        case "tellWhen":
            self = .answer(TellWhenAnswer(o))
        case "tellWhenDone":
            self = .news(TellWhenNews(o))
        default:
            return nil
        }
    }
}
