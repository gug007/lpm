import SwiftUI

/// The plan the Mac made, as the phone's sheet words it: how many steps, each
/// row, the prompt, and what Start will do when it isn't plain.
struct TalkPlanCard: View {
    let plan: WatchPlan

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Run this plan? · \(plan.title)")
                .font(.footnote.weight(.semibold))
            ForEach(Array(plan.lines.enumerated()), id: \.offset) { _, line in
                Text(line)
                    .font(.footnote)
            }
            if !plan.prompt.isEmpty {
                Text(plan.prompt)
                    .font(.footnote)
                    .italic()
                    .foregroundStyle(.secondary)
            }
            if !plan.canRun {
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
