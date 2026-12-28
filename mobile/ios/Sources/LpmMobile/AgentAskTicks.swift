import Foundation

/// The boxes ticked in a pick-many question and still on their way to the Mac, with the
/// user's own choice written among them, then its Submit. They go one at a time, each once
/// the Mac's screen shows the one before, and the card shows them ticked meanwhile.
struct AgentAskTicks: Equatable {
    private struct Step: Equatable {
        let key: String
        /// What the box turns to; nil for Submit, which nothing follows.
        let on: Bool?
        /// The words that go in its box, for the user's own choice.
        var text: String? = nil
    }

    private let question: String
    private var steps: [Step]

    /// Nil when `option` isn't a box, whose answer nothing can follow.
    init?(_ option: AgentDialogOption, in dialog: AgentDialog) {
        guard option.toggles else { return nil }
        question = dialog.question
        steps = [Step(key: option.key, on: option.checked != true)]
    }

    /// Nil when `option` isn't a pick-many question's own choice.
    init?(writing text: String, in option: AgentDialogOption, of dialog: AgentDialog) {
        guard let step = Self.step(writing: text, in: option) else { return nil }
        question = dialog.question
        steps = [step]
    }

    private static func step(writing text: String, in option: AgentDialogOption) -> Step? {
        guard option.input, option.checked != nil else { return nil }
        return Step(key: option.key, on: !AskWords.packed(text).isEmpty, text: text)
    }

    /// The words the first one writes; nil for a tick or Submit.
    var text: String? { steps.first?.text }

    /// More can follow: Submit isn't on its way yet.
    var open: Bool { steps.last?.on != nil }

    /// Adds `option` after the ones on their way; false for one that can't follow them.
    mutating func add(_ option: AgentDialogOption) -> Bool {
        guard open, option.toggles || option.key == AgentDialogOption.submitKey else { return false }
        steps.append(Step(key: option.key, on: option.toggles ? shown(option) != true : nil))
        return true
    }

    /// Adds the user's own choice after the ones on their way.
    mutating func add(writing text: String, in option: AgentDialogOption) -> Bool {
        guard open, let step = Self.step(writing: text, in: option) else { return false }
        steps.append(step)
        return true
    }

    /// Whether the words the first one writes are in their box on `dialog`: new words in a
    /// box that was ticked already leave the dialog's name as it was.
    func wrote(in dialog: AgentDialog?) -> Bool {
        guard let step = steps.first, step.text != nil, let dialog, dialog.question == question,
              let option = dialog.options.first(where: { $0.key == step.key }) else { return false }
        return Self.stands(step, option)
    }

    private static func stands(_ step: Step, _ option: AgentDialogOption) -> Bool {
        option.checked == step.on && step.text.map { AskWords.packed($0) == AskWords.packed(option.text ?? "") } != false
    }

    /// What `option`'s box shows: what it turns to once the ones on their way are there.
    func shown(_ option: AgentDialogOption) -> Bool? {
        steps.last { $0.key == option.key }?.on ?? option.checked
    }

    /// Submit is waiting on the ticks before it.
    var submits: Bool { steps.last?.on == nil }

    /// The first is on the Mac's screen, now `dialog`: the answer that goes next. A box
    /// that already stands as wanted takes none, and nil ends the row.
    mutating func next(in dialog: AgentDialog?) -> AgentDialogOption? {
        steps.removeFirst()
        guard let dialog, dialog.question == question else { return nil }
        while let step = steps.first {
            let options = dialog.options + [dialog.submit].compactMap { $0 }
            guard let option = options.first(where: { $0.key == step.key }) else { return nil }
            if step.on == nil || !Self.stands(step, option) { return option }
            steps.removeFirst()
        }
        return nil
    }
}
