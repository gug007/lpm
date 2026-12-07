import SwiftUI

/// One notification in the list: the project, what it waits on, and since when.
struct ItemRow: View {
    let item: WatchItem

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(item.title)
                .font(.headline)
                .lineLimit(1)
            Text(item.subtitle.isEmpty ? item.body : item.subtitle)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .lineLimit(2)
            Text(item.date, style: .relative)
                .font(.caption2)
                .foregroundStyle(.tertiary)
        }
    }
}
