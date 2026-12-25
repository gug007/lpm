import SwiftUI

/// The models used in the period: each one's share of the tokens and its cost, as
/// the desktop's Breakdown card lists them.
struct StatsModelsCard: View {
    let rows: [UsageModelRow]
    @State private var showsAll = false

    static let cap = 4

    var body: some View {
        StatsSectionCard(title: "Models") {
            Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 12) {
                ForEach(showsAll ? rows : Array(rows.prefix(Self.cap))) { row in
                    let meta = providerMeta(row.provider)
                    GridRow {
                        HStack(spacing: 8) {
                            Circle().fill(meta.color).frame(width: 9, height: 9)
                            Text(row.name)
                                .font(.subheadline.weight(.medium))
                                .lineLimit(1)
                                .accessibilityLabel("\(row.name), \(meta.label)")
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        Text(row.shareText)
                            .foregroundStyle(.secondary)
                            .fixedSize()
                            .gridColumnAlignment(.trailing)
                        Text(row.costText)
                            .fontWeight(row.cost == nil ? .regular : .semibold)
                            .foregroundStyle(row.cost == nil ? .secondary : .primary)
                            .fixedSize()
                            .gridColumnAlignment(.trailing)
                    }
                    .font(.subheadline)
                    .monospacedDigit()
                }
            }
            if rows.count > Self.cap {
                Button(showsAll ? "Show less" : "Show all (\(rows.count))") {
                    withAnimation(.easeOut(duration: 0.2)) { showsAll.toggle() }
                }
                .font(.subheadline.weight(.medium))
            }
        }
    }
}
