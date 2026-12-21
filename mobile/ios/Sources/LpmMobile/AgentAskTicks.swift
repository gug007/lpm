import Foundation

/// The boxes ticked in a pick-many question and still on their way to the Mac, then
/// its Submit. They go one at a time, each once the Mac's screen shows the one before,
/// and the card shows them ticked meanwhile.
struct AgentAskTicks: Equatable {
    private struct Step: Equatable {
        let key: String
        /// What the box turns to; nil for Submit, which nothing follows.
        let on: Bool?
    }

    private let question: String
    private var steps: [Step]

    /// Nil when `option` isn't a box, whose answer nothing can follow.
    init?(_ option: AgentDialogOption, in dialog: AgentDialog) {
        guard option.toggles else { return nil }
        question = dialog.question
        steps = [Step(key: option.key, on: option.checked != true)]
    }

    /// More can follow: Submit isn't on its way yet.
    var open: Bool { steps.last?.on != nil }

    /// Adds `option` after the ones on their way; false for one that can't follow them.
    mutating func add(_ option: AgentDialogOption) -> Bool {
        guard open, option.toggles || option.key == AgentDialogOption.submitKey else { return false }
        steps.append(Step(key: option.key, on: option.toggles ? shown(option) != true : nil))
        return true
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
            if step.on == nil || option.checked != step.on { return option }
            steps.removeFirst()
        }
        return nil
    }
}
