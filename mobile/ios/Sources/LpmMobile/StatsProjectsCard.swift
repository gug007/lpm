import SwiftUI

/// The Stats screen's projects: a project's copies are part of its row and listed on a
/// tap, and the ones no longer in lpm share the last row.
struct StatsProjectsCard: View {
    @Environment(AppModel.self) private var model
    let rows: [UsageProjectRow]
    let days: Int
    let localNames: Bool
    @State private var unfolded: Set<String> = []

    private static let cap = 8

    private var projects: [UsageProjectRow] { rows.filter { !$0.isRemoved } }
    private var maxTokens: Int { max(1, rows.map(\.tokens).max() ?? 0) }

    var body: some View {
        StatsSectionCard(title: "Top projects") {
            if rows.isEmpty {
                StatsEmptyRow(text: "Nothing in \(usagePeriodLabel(days))")
            } else {
                VStack(spacing: 12) {
                    ForEach(projects.prefix(Self.cap)) { row in
                        StatsProjectRow(row: row, name: name(row), share: share(row),
                                        unfolded: unfolded.contains(row.key)) { toggle(row.key) }
                        if unfolded.contains(row.key) {
                            ForEach(row.copies) { copy in
                                StatsProjectRow(row: copy, name: name(copy), share: share(copy))
                                    .padding(.leading, 16)
                            }
                        }
                    }
                    if projects.count > Self.cap {
                        Text("+\(projects.count - Self.cap) more")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    ForEach(rows.filter(\.isRemoved)) { row in
                        StatsProjectRow(row: row, name: UsageProjects.removed, share: share(row))
                    }
                }
            }
        }
    }

    private func name(_ row: UsageProjectRow) -> String {
        localNames ? model.projectLabel(row.key) : row.label
    }

    private func share(_ row: UsageProjectRow) -> Double { Double(row.tokens) / Double(maxTokens) }

    private func toggle(_ key: String) {
        withAnimation(.snappy(duration: 0.25)) {
            if unfolded.contains(key) { unfolded.remove(key) } else { unfolded.insert(key) }
        }
    }
}
