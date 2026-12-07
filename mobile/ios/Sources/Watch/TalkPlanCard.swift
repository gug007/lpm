import SwiftUI

/// The plan the Mac made, as the phone's sheet words it: how many steps, each
/// with its symbol, the prompt, and what approving will do when it isn't plain.
/// A project or agent no one named is a button that chooses it.
struct TalkPlanCard: View {
    let plan: WatchPlan
    let onPick: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Run this plan? · \(plan.title)")
                .font(.footnote.weight(.semibold))
            ForEach(Array(plan.steps.enumerated()), id: \.offset) { _, step in
                if step.missing && plan.pick != nil {
                    Button(action: onPick) {
                        HStack {
                            Label(step.text, systemImage: step.icon)
                            Spacer(minLength: 4)
                            Image(systemName: "chevron.right")
                                .foregroundStyle(.secondary)
                        }
                        .font(.footnote)
                        .foregroundStyle(.orange)
                    }
                } else {
                    Label(step.text, systemImage: step.icon)
                        .font(.footnote)
                        .foregroundStyle(step.missing ? .orange : .primary)
                }
            }
            if !plan.prompt.isEmpty {
                Text(plan.prompt)
                    .font(.footnote)
                    .italic()
                    .foregroundStyle(.secondary)
            }
            if !plan.canRun && plan.pick == nil {
                Text("Finish this plan on your iPhone.")
                    .font(.caption2)
                    .foregroundStyle(.orange)
            } else if !plan.footnote.isEmpty {
                Text(plan.footnote)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
    }
}
