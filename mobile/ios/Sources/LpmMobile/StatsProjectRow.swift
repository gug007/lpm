import SwiftUI

/// One project of the Stats screen, or the removed ones together with their names under it.
struct StatsProjectRow: View {
    let row: UsageProjectRow
    let name: String
    /// Of the longest bar.
    let share: Double
    var unfolded = false
    var onUnfold: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 8) {
                Text(name)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(row.isRemoved ? .secondary : .primary)
                    .lineLimit(1)
                if row.isRemoved {
                    Text("\(row.copies.count)")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                } else if let onUnfold, !row.copies.isEmpty {
                    Button(action: onUnfold) {
                        Text(row.copiesText)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .padding(.vertical, 6)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.vertical, -6)
                    .layoutPriority(1)
                    .accessibilityHint(unfolded ? "Hides the copies" : "Lists the copies")
                }
                Spacer(minLength: 8)
                Text(formatTokenCount(row.tokens))
                    .font(.subheadline.weight(.semibold))
                    .monospacedDigit()
            }
            StatsShareBar(fraction: share, color: .secondary)
            Text(detail)
                .font(.caption)
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
    }

    private var detail: String {
        guard row.isRemoved else { return row.sessionsText }
        return "\(row.sessionsText) · \(row.copies.map(\.label).sorted().joined(separator: ", "))"
    }
}
