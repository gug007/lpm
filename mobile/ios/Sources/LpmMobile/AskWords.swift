import Foundation

/// An answer in the user's own words, written for a question's text box and not sent yet.
struct AskWords {
    let option: AgentDialogOption
    let text: String
    /// Once the Mac took it.
    var done: () -> Void = {}
    /// Once it didn't go, with what to tell the user.
    var failed: (String) -> Void = { _ in }

    /// The box holds these words already.
    var stands: Bool { Self.packed(text) == Self.packed(option.text ?? "") }

    /// The most characters the Mac types into a question (PROTOCOL.md, Answering in words).
    static let limit = 1000
    static let tooLong = "That answer is too long. Keep it under 1,000 characters."
    static let noteTooLong = "That note is too long. Keep it under 1,000 characters."

    /// Whether the Mac would turn `text` down for its length, counted as it types it.
    static func isTooLong(_ text: String) -> Bool {
        guard text.unicodeScalars.count > limit else { return false }
        let lines = text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        return lines.joined(separator: "\n").unicodeScalars.count > limit
    }

    /// `text` without its spaces and line ends: the screen's rows don't tell a line's end from a wrap.
    static func packed(_ text: String) -> String { text.filter { !$0.isWhitespace } }
}

/// What a message box has for the question it answers, asked as the question is sent.
enum BoxedWords {
    case none
    /// They can't go yet, which the message box says: a picture is still on its way.
    case held
    case words(AskWords)
}
