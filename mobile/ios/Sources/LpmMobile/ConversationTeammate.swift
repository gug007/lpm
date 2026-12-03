import Foundation

/// One message from another Claude session on the agent's team (PROTOCOL.md, An
/// agent's conversation): who sent it, how its turn went, and what it wrote.
struct ConversationTeammateMessage: Equatable {
    enum State: String {
        /// Something it wrote.
        case message
        /// Its turn is over, and it reports how it went.
        case finished
        /// It stopped on an error.
        case failed
        /// Its turn is over, with nothing to say.
        case idle
    }

    let from: String
    let color: String
    let summary: String
    let state: State
    /// Markdown: what it wrote, the report it finished with, or why it stopped.
    let text: String

    /// The colors Claude gives teammates, each a desktop accent.
    private static let accents: Set<String> = ["blue", "green", "yellow", "purple", "orange", "cyan", "pink", "red"]

    init(_ o: [String: Any]) {
        from = o["from"] as? String ?? ""
        color = o["color"] as? String ?? ""
        summary = o["summary"] as? String ?? ""
        state = State(rawValue: o["state"] as? String ?? "") ?? .message
        text = o["text"] as? String ?? ""
    }

    var name: String { from.isEmpty ? "Teammate" : from }

    /// Its own color, blue for one the desktop has no accent for.
    var tint: ActionTint { ActionTint(Self.accents.contains(color) ? color : "blue")! }

    /// Its first words: the line it gave, else the start of what it wrote.
    var gist: String {
        let words = summary.isEmpty ? MarkdownText.plainText(text) : summary
        return words.split(whereSeparator: \.isNewline).map(String.init).joined(separator: " ")
    }
}
