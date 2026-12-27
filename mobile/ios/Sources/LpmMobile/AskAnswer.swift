import Foundation

/// The text box a terminal's message box writes the answer for. Picking one in the
/// conversation's question card ("Something else", a pick-many question's own
/// choice, a plan's "Tell Claude what to change") moves the writing to the message
/// box, where pictures, earlier messages and dictation go in as they do in any
/// message. It lasts until the answer is sent or put away, or the question leaves
/// the screen. The desktop's store/askAnswer.ts.
struct AskAnswerTarget: Equatable {
    let read: AgentDialogRead
    let option: AgentDialogOption
    /// The agent's short name, for what a plan's box asks.
    let agent: String

    var terminal: String { read.terminalId }
    var dialogId: String { read.dialog?.id ?? "" }
    /// What the answer is to: the question, or for a question drawn without one,
    /// the last line of what it shows in its place.
    var about: String {
        guard let dialog = read.dialog else { return "" }
        let question = dialog.question.trimmingCharacters(in: .whitespacesAndNewlines)
        if !question.isEmpty { return question }
        return dialog.details.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .last { !$0.isEmpty } ?? ""
    }
    var plan: Bool { option.approves }
    var ticks: Bool { option.checked != nil }

    /// What the banner over the message box calls the answer.
    var label: String { option.answerWhat }

    /// What the empty message box says while it writes the answer.
    var placeholder: String { option.answerPlaceholder(agent: agent) }

    /// What the message box starts from: the box's text on screen, when nothing is
    /// written or attached in any of its tabs (`draft` is all their text).
    func prefill(draft: String, attachments: Int = 0) -> String? {
        guard let held = option.text, !held.isEmpty, attachments == 0,
              draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return held
    }

    /// Whether `read` still shows the question this answers.
    func answers(_ read: AgentDialogRead?) -> Bool {
        guard let read, read.terminalId == terminal, let id = read.dialog?.id else { return false }
        return id == dialogId
    }
}

extension AgentDialogOption {
    /// What an answer written for it is, as the message box and the card name it.
    var answerWhat: String {
        if approves { return "What to change" }
        if amends { return refuses ? "What to do instead" : "What to do next" }
        return checked != nil ? "Your own choice" : "Your answer"
    }

    /// What the box says while an answer to it is written there.
    func answerPlaceholder(agent: String) -> String {
        let who = agent.isEmpty ? "the agent" : agent
        if approves { return "Tell \(who) what to change…" }
        if amends { return refuses ? "Tell \(who) what to do instead…" : "Tell \(who) what to do next…" }
        return checked != nil ? "Add your own choice…" : "Type your own answer…"
    }
}

/// The answers being written in a message box, by terminal, and the terminals whose
/// message box is on screen to take one. Reached as `model.agentDialogs.answers`.
@Observable @MainActor
final class AskAnswerStore {
    private(set) var targets: [String: AskAnswerTarget] = [:]
    /// The yes and no a message sent meanwhile can go with, by terminal.
    private(set) var choices: [String: AskChoice] = [:]
    private var composers: [String: Int] = [:]

    static let changed = "The question changed on screen. Look at it again."

    func hasComposer(_ terminal: String) -> Bool { composers[terminal, default: 0] > 0 }

    func composerAppeared(_ terminal: String) {
        composers[terminal, default: 0] += 1
    }

    /// The message box leaves the screen, and an answer it was writing ends.
    func composerGone(_ terminal: String) {
        let left = composers[terminal, default: 0] - 1
        composers[terminal] = left > 0 ? left : nil
        if left <= 0 {
            clear(terminal)
            putOff(terminal)
        }
    }

    /// Asks over the message box which answer its message goes with.
    func offer(_ choice: AskChoice) { choices[choice.read.terminalId] = choice }

    /// The message stays in the box, to go with neither.
    func putOff(_ terminal: String) {
        if choices[terminal] != nil { choices[terminal] = nil }
    }

    /// Writes the answer to `option` of the dialog `read` shows in its terminal's
    /// message box; false, and nothing changed, when no box is there to take it.
    func start(_ option: AgentDialogOption, of read: AgentDialogRead, agent: String) -> Bool {
        guard option.input, read.dialog != nil, hasComposer(read.terminalId) else { return false }
        let target = AskAnswerTarget(read: read, option: option, agent: agent)
        if targets[read.terminalId] != target { targets[read.terminalId] = target }
        putOff(read.terminalId)
        return true
    }

    func clear(_ terminal: String) {
        if targets[terminal] != nil { targets[terminal] = nil }
    }

    /// The terminal's screen was read again: an answer to a question no longer on it ends.
    func apply(_ read: AgentDialogRead) {
        if let target = targets[read.terminalId], !target.answers(read) { clear(read.terminalId) }
        if let choice = choices[read.terminalId], !choice.asks(read) { putOff(read.terminalId) }
    }

    /// The option of the question `dialog` that its terminal's message box answers.
    func writing(_ dialog: AgentDialog, in terminal: String) -> String? {
        guard let target = targets[terminal], target.dialogId == dialog.id else { return nil }
        return target.option.key
    }
}

extension AgentDialogStore {
    /// Writes `text` as `target`'s answer, with a yes when `approve`. `done` once the
    /// Mac took it; `failed` with what to tell the user, the answer put away when the
    /// question changed. Nothing happens while another answer is on its way.
    func answer(_ target: AskAnswerTarget, text: String, approve: Bool,
                done: @escaping () -> Void, failed: @escaping (String) -> Void) {
        let terminal = target.terminal
        guard picking[terminal] == nil, !acting.contains(terminal) else { return }
        let answers = self.answers
        let went = write(target.option, text: text, approve: approve, of: target.read) {
            answers.clear(terminal)
            done()
        } failed: { error, refused in
            guard refused else { return failed("Couldn't answer: \(error)") }
            answers.clear(terminal)
            failed(AskAnswerStore.changed)
        }
        guard !went else { return }
        answers.clear(terminal)
        failed(AskAnswerStore.changed)
    }
}

extension AppModel {
    /// Whether `target`'s question is still the one its terminal's agent, in
    /// `project`, waits on.
    func stillAsks(_ target: AskAnswerTarget, in project: String) -> Bool {
        target.answers(asked(terminal: target.terminal, project: project)?.read)
    }

    /// The question the agent in `terminal` waits on, as last read off its screen,
    /// and the agent's short name.
    func asked(terminal: String, project: String) -> (read: AgentDialogRead, agent: String)? {
        guard let row = agentRow(terminal: terminal, project: project), row.state == .needsYou,
              let read = agentDialogs.read(terminal: terminal, key: row.id) else { return nil }
        return (read, providerMeta(row.provider).short)
    }
}
