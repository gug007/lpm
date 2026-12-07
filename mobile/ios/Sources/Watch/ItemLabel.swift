import SwiftUI

/// Above an answer: what the item waits on, as a symbol, then who asks and the
/// project ("CLAUDE · billing-api").
struct ItemLabel: View {
    let item: WatchItem

    var body: some View {
        Label {
            Text(item.from.isEmpty ? item.title : "\(item.from.uppercased()) · \(item.title)")
                .lineLimit(2)
        } icon: {
            Image(systemName: item.kind.icon)
        }
        .font(.caption2.weight(.semibold))
        .foregroundStyle(item.kind.color)
        .accessibilityLabel(([item.kind.name, item.from, item.title].filter { !$0.isEmpty }).joined(separator: ", "))
    }
}
