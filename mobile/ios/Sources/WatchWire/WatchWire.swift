import Foundation

/// What lpm Link on the Watch asks lpm Link on the iPhone over WatchConnectivity.
/// The Watch can't reach a Mac itself (watchOS keeps WebSockets from ordinary
/// apps), so the iPhone answers each from what it holds or carries it to the Mac
/// the way a notification's button does.
enum WatchRequest: Codable, Equatable {
    /// Who needs you, and the agents at work.
    case list
    /// Press `action` on `item` of that list, with the words a text button takes, to the
    /// question the item asked (`WatchItem.asked`): it may ask another one by now.
    case answer(item: String, action: String, text: String?, asked: WatchQuestion? = nil)
    /// Talk: what the Mac would do for `text`, or its answer to it.
    case talkPlan(text: String)
    /// Talk: run the plan the Watch showed.
    case talkRun(plan: String)
    /// Talk: fill what the plan lacks (its project, or its agent's tab) with `option`.
    case talkPick(plan: String, option: String)
}

struct WatchReply: Codable, Equatable {
    var items: [WatchItem]?
    /// With `items`: the agents at work; nil with none, or from an older iPhone.
    var working: WatchWorking?
    /// With `items`: true when the iPhone has no Mac to hear from, nor the demo.
    var noMac: Bool?
    var plan: WatchPlan?
    /// Talk: what the Mac answered a question with.
    var answer: WatchAnswer?
    /// What went wrong, in a sentence for the user; nil when it went through.
    var error: String?

    static func failed(_ error: String) -> WatchReply { WatchReply(error: error) }
}

/// What a notification waits on, which the Watch's badge says.
enum WatchKind: String, Codable {
    /// A permission prompt: Allow or Deny.
    case permission
    /// A question an agent or an automation asks.
    case question
    /// A finished turn, which takes a reply.
    case finished

    /// The agent or automation can't go on without an answer.
    var blocks: Bool { self != .finished }
}

/// Which question an item asks: the one on the agent's screen, and the report it waits in.
/// The same question asked again is another one, of a later report.
struct WatchQuestion: Codable, Equatable, Hashable {
    var dialog: String? = nil
    var ts: Int? = nil

    static let changed = "The question changed. Check it again before answering."
}

/// Something on the iPhone that needs you: an agent waiting on a prompt or a
/// question, a finished turn that takes a reply, an automation's question. Each is a
/// notification a button answers, or an agent still waiting without one.
struct WatchItem: Codable, Equatable, Hashable, Identifiable {
    /// The notification's request identifier on the iPhone, or the waiting agent's.
    let id: String
    let kind: WatchKind
    /// The project, as the Mac's sidebar names it.
    let title: String
    /// Who asks: the agent's tab ("Claude") or the automation.
    let from: String
    /// The question, or the words a finished turn ended on.
    let headline: String
    /// The lines about it: a prompt's command, a finished turn's changes.
    let details: [String]
    /// Which of `details` is a command, shown as code.
    let code: Int?
    let date: Date
    /// None when only the iPhone can answer it.
    let buttons: [WatchButton]
    /// For an agent without a notification, when the iPhone last knew it was waiting.
    var asOf: Date? = nil
    /// True for the demo Mac's, so a press acts on nothing real.
    var demo: Bool? = nil
    /// The question its buttons answer; nil for a finished turn, or from an older iPhone.
    var asked: WatchQuestion? = nil
}

/// One of a notification's buttons, as the iPhone registered it.
struct WatchButton: Codable, Equatable, Hashable, Identifiable {
    /// The action's identifier, sent back as is.
    let id: String
    let title: String
    /// Takes words: "Reply", "Tell Claude…", "Type something…".
    let written: Bool
    let destructive: Bool
    let placeholder: String
    /// Words to answer with in one tap, above the text field.
    var suggestions: [String] = []
}

/// A Talk plan as the Watch shows it before it is approved: what will happen, a
/// step a row.
struct WatchPlan: Codable, Equatable, Hashable {
    let id: String
    let title: String
    /// What the plan does, as a symbol: beside it among Talk's recents.
    let icon: String
    let steps: [WatchStep]
    let prompt: String
    /// What approving will do, when that isn't plain.
    let footnote: String
    let canRun: Bool
    /// The run button, as the iPhone's plan sheet names it: Approve, or Schedule.
    let button: String
    /// What the plan lacks that the Watch can choose: its project or its agent.
    let pick: WatchPick?
    /// True for the demo Mac's, so running it acts on nothing real.
    var demo: Bool? = nil
}

/// What the Mac answered a Talk question with ("is the agent done?").
struct WatchAnswer: Codable, Equatable, Hashable {
    let title: String
    let lines: [String]
}

/// One row of a plan: a symbol and a line.
struct WatchStep: Codable, Equatable, Hashable {
    let icon: String
    let text: String
    /// The project or agent no one named, which `WatchPlan.pick` fills.
    let missing: Bool
}

/// The choices for what a plan lacks.
struct WatchPick: Codable, Equatable, Hashable {
    /// "Project" or "Agent".
    let title: String
    let options: [WatchOption]
}

struct WatchOption: Codable, Equatable, Hashable, Identifiable {
    /// The project's name or the tab's key, sent back as is.
    let id: String
    let title: String
}

enum WatchWire {
    /// The one key a message carries: the request or reply, as JSON.
    static let key = "json"

    static func message<T: Encodable>(_ value: T) -> [String: Any] {
        guard let data = try? JSONEncoder().encode(value) else { return [:] }
        return [key: data]
    }

    static func decode<T: Decodable>(_ type: T.Type, from message: [String: Any]) -> T? {
        guard let data = message[key] as? Data else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}

/// Words a written answer often is, offered above the text field so a tap
/// answers without dictating.
enum WatchSuggestions {
    /// A finished turn's Reply.
    static let reply = ["Continue", "Looks good, commit it", "Run the tests", "Explain the change"]
    /// A permission prompt's "Tell Claude…": what to do instead.
    static let instead = ["Ask me first", "Try another way", "Stop here"]
}
