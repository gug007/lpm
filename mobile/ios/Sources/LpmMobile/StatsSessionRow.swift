import SwiftUI

struct StatsSessionRow: View {
    @Environment(AppModel.self) private var model
    let session: UsageSession
    let machineName: String?
    /// It ran on this computer, so its project is named as the projects list names it.
    let local: Bool

    private var project: String {
        UsageProjects.removedName(session.project)
            ?? (local ? model.projectLabel(session.project) : session.project)
    }

    var body: some View {
        let meta = providerMeta(session.provider)
        let cost = estimateSessionCost(session)
        HStack(spacing: 10) {
            Circle().fill(meta.color).frame(width: 9, height: 9)
            VStack(alignment: .leading, spacing: 3) {
                Text(project)
                    .font(.subheadline.weight(.medium))
                    .lineLimit(1)
                HStack(spacing: 6) {
                    Text(usageModelName(session.model))
                        .lineLimit(1)
                    if let machineName {
                        Text("·")
                        Text(machineName)
                            .lineLimit(1)
                    }
                    Text("·")
                    Text(relativeUsageTime(session.lastAt))
                        .lineLimit(1)
                }
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 3) {
                Text(formatTokenCount(session.tokens.totalTokens))
                    .font(.subheadline.weight(.semibold))
                Text(cost.map(formatPrice) ?? "—")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .accessibilityLabel(cost.map { "\(formatPrice($0)) API cost" } ?? "No known price")
            }
            .monospacedDigit()
        }
    }
}
