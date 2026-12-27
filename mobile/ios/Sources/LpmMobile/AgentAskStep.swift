import SwiftUI

extension AgentDialog {
    struct Step: Equatable {
        let number: Int
        let total: Int
        let name: String
    }

    /// Which of a form's questions is on screen. Nil for a question of its own, on
    /// the last step, whose title says what it is, and where none shows as current.
    var step: Step? {
        guard let tabs, tabs.count > 2, let at = tabs.firstIndex(where: \.current), at < tabs.count - 1 else { return nil }
        return Step(number: at + 1, total: tabs.count - 1, name: tabs[at].label)
    }
}

/// Over one of several questions an agent asks at once: which of them it is, and the
/// short name the agent gave it. The desktop's AgentAskStep.
struct AgentAskStep: View {
    let step: AgentDialog.Step

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("Question \(step.number) of \(step.total)")
                .fontWeight(.medium)
                .foregroundStyle(.orange)
                .fixedSize()
            Text(step.name)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .font(.caption)
        .accessibilityElement(children: .combine)
    }
}
