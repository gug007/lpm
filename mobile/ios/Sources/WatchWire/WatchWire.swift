import Foundation

/// What lpm Link on the Watch asks lpm Link on the iPhone over WatchConnectivity.
/// The Watch can't reach a Mac itself (watchOS keeps WebSockets from ordinary
/// apps), so the iPhone answers each from its notifications or carries it to the
/// Mac the way a notification's button does.
enum WatchRequest: Codable, Equatable {
    /// Who needs you: the iPhone's notifications that a button answers.
    case list
    /// Press `action` on notification `item`, with the words a text button takes.
    case answer(item: String, action: String, text: String?)
    /// Talk: what the Mac would do for `text`.
    case talkPlan(text: String)
    /// Talk: run the plan the Watch showed.
    case talkRun(plan: String)
}

struct WatchReply: Codable, Equatable {
    var items: [WatchItem]?
    var plan: WatchPlan?
    /// What went wrong, in a sentence for the user; nil when it went through.
    var error: String?

    static func failed(_ error: String) -> WatchReply { WatchReply(error: error) }
}

/// A notification on the iPhone that a button answers: an agent waiting on a
/// prompt or a question, a finished turn that takes a reply, an automation's
/// question.
struct WatchItem: Codable, Equatable, Hashable, Identifiable {
    /// The notification's request identifier on the iPhone.
    let id: String
    let title: String
    let subtitle: String
    let body: String
    let date: Date
    let buttons: [WatchButton]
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

/// A Talk plan as the Watch shows it before Start: what will happen, in lines.
struct WatchPlan: Codable, Equatable, Hashable {
    let id: String
    let title: String
    let lines: [String]
    let prompt: String
    let footnote: String
    let canRun: Bool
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
