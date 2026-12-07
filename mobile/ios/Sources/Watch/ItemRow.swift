import SwiftUI

/// One notification in the list: what it waits on, the project and who asks,
/// and the question itself.
struct ItemRow: View {
    let item: WatchItem

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: item.kind.icon)
                Text(item.kind.name)
                    .textCase(.uppercase)
                    .lineLimit(1)
                Spacer(minLength: 2)
                Text(Self.age(item.date))
                    .foregroundStyle(.secondary)
            }
            .font(.caption2.weight(.semibold))
            .foregroundStyle(item.kind.color)
            (Text(item.title) + Text(item.from.isEmpty ? "" : " · \(item.from)").foregroundStyle(.secondary))
                .font(.headline)
                .lineLimit(1)
            Text(item.headline)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        }
        .accessibilityElement(children: .combine)
    }

    /// How long it has waited, short enough for the badge's row: "now", "9m",
    /// "3h", "2d".
    static func age(_ date: Date, now: Date = .now) -> String {
        let minutes = Int(now.timeIntervalSince(date) / 60)
        if minutes < 1 { return "now" }
        if minutes < 60 { return "\(minutes)m" }
        if minutes < 24 * 60 { return "\(minutes / 60)h" }
        return "\(minutes / (24 * 60))d"
    }
}
