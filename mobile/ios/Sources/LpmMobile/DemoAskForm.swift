import Foundation

/// The form of questions Claude asks in Demo Mode once told to update the cart
/// badge, as Claude Code draws AskUserQuestion: a tab per question, the first
/// with a preview of each answer and a note, then a review of the answers before
/// Submit (PROTOCOL.md, A question form).
struct DemoAskForm {
    struct Question {
        let tab: String
        let text: String
        let options: [(label: String, description: String)]
        /// Each option's preview, for a question that draws one.
        var previews: [[String]]? = nil
    }

    enum Outcome: Equatable {
        case moved
        case submitted
        case cancelled
        case refused(String)
    }

    static let questions = [
        Question(tab: "Badge", text: "How should the cart badge show the checkout step?",
                 options: [("Item count", "The number of items, as it does now"),
                           ("Step dots", "A dot for each step, filled as you go"),
                           ("Step name", "The step you're on, by name")],
                 previews: [badge(" Cart       (3) ", "3 items · $84.00"),
                            badge(" Cart   ● ● ○   ", "Step 2 of 3: Payment"),
                            badge(" Cart · Payment ", "Shipping done, payment next")]),
        Question(tab: "Placement", text: "Where should the badge sit on small screens?",
                 options: [("Header", "Beside the cart icon, top right"),
                           ("Bottom bar", "On the tab bar's cart button")]),
        Question(tab: "Motion", text: "Should the badge animate when the step changes?",
                 options: [("Subtle pulse", "One short pulse as the step changes"),
                           ("No animation", "The badge changes in place")]),
    ]

    private static func badge(_ inside: String, _ caption: String) -> [String] {
        let rule = String(repeating: "─", count: inside.count)
        return ["┌\(rule)┐", "│\(inside)│", "└\(rule)┘", "", caption]
    }

    /// The tab on screen: a question's index, or the review's after them.
    private(set) var tab = 0
    /// Each question's answer: its option's index.
    private(set) var answers: [Int?] = Array(repeating: nil, count: questions.count)
    /// The option each tab highlights.
    private(set) var highlight = Array(repeating: 0, count: questions.count + 1)
    /// The note to the first question's answer.
    private(set) var note = ""

    private var reviewing: Bool { tab == Self.questions.count }

    var dialog: AgentDialog {
        let done = answers.map { $0 == nil ? "0" : "1" }.joined()
        let tabs = Self.questions.enumerated().map { i, q in
            AgentDialogTab(label: q.tab, done: answers[i] != nil, current: i == tab)
        } + [AgentDialogTab(label: "Submit", done: true, current: reviewing)]
        let id = "demo-badge-form-\(tab)-\(done)"
        if reviewing {
            let details = Self.questions.indices.compactMap { q in
                answers[q].map { "\(Self.questions[q].text) → \(Self.questions[q].options[$0].label)" }
            }
            let options = ["Submit answers", "Cancel"].enumerated().map { i, label in
                AgentDialogOption(key: "\(i + 1)", label: label, description: "", typed: false,
                                  selected: highlight[tab] == i)
            }
            return AgentDialog(id: id, question: "Review your answers", details: details, options: options,
                               tabs: tabs)
        }
        let question = Self.questions[tab]
        let options = question.options.enumerated().map { i, option in
            AgentDialogOption(key: "\(i + 1)", label: option.label, description: option.description, typed: false,
                              chosen: answers[tab] == i, selected: highlight[tab] == i)
        }
        return AgentDialog(id: id, question: question.text, details: [], options: options, tabs: tabs,
                           preview: question.previews?[highlight[tab]],
                           note: question.previews == nil ? nil : note)
    }

    /// What Claude says once the answers are in.
    var summary: String {
        let picked = Self.questions.indices.map { q in
            answers[q].map { Self.questions[q].options[$0].label } ?? "no preference"
        }
        let noted = note.isEmpty ? "" : " I'll keep your note in mind: \(note)."
        return "Updating the cart badge: **\(picked[0])**, in the **\(picked[1])**, " +
            "\(picked[2] == "Subtle pulse" ? "with a short pulse" : "changing in place") as the step moves on.\(noted)"
    }

    /// Picks option `key` of the tab on screen: answers its question and moves to
    /// the next tab, or on the review submits or cancels.
    mutating func pick(_ key: String) -> Outcome {
        guard let index = Int(key).map({ $0 - 1 }), index >= 0, index < dialog.options.count else {
            return .refused("That choice isn't one the question offers.")
        }
        if reviewing { return index == 0 ? .submitted : .cancelled }
        answers[tab] = index
        highlight[tab] = index
        tab += 1
        return .moved
    }

    /// Does a `form` action, as Claude Code does its key.
    mutating func act(_ form: [String: Any]) -> Outcome {
        let by = (form["by"] as? Int ?? 0).signum()
        switch form["kind"] as? String {
        case "tab":
            guard let to = form["to"] as? Int, (0...Self.questions.count).contains(to) else {
                return .refused("That question isn't one the form has.")
            }
            tab = to
        case "step":
            tab = min(max(tab + by, 0), Self.questions.count)
        case "move":
            highlight[tab] = min(max(highlight[tab] + by, 0), dialog.options.count - 1)
        case "note":
            guard dialog.note != nil else { break }
            let text = (form["text"] as? String ?? "").components(separatedBy: .newlines).joined(separator: " ")
            note = String(text.trimmingCharacters(in: .whitespaces).prefix(1000))
        case "cancel":
            return .cancelled
        default:
            break
        }
        return .moved
    }
}
