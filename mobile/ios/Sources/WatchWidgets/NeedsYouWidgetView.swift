import SwiftUI
import WidgetKit

/// How many need you, orange while a prompt or question waits; the rectangle
/// adds the first of them, as the list shows it. An old list is dimmed, and the
/// rectangle says how old.
struct NeedsYouWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: NeedsYouEntry

    private var items: [WatchItem] { entry.glance?.items ?? [] }
    private var tint: Color {
        let tint: Color = (entry.glance?.blocking ?? 0) > 0 ? .orange : .green
        return entry.stale ? tint.opacity(0.45) : tint
    }
    private var count: String { "\(items.count)" }
    private var noMac: Bool { entry.glance?.noMac == true }
    private var nothing: String { noMac ? "Not connected to a computer" : "Nothing needs you" }
    private var inlineNothing: String { noMac ? "not connected" : "nothing needs you" }

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Circle()
                    .stroke(tint, lineWidth: 4)
                    .padding(3)
                    .widgetAccentable()
                Text(count)
                    .font(.title2.weight(.bold))
            }
            .accessibilityLabel(items.isEmpty ? nothing : entry.glance?.needYou ?? "")
        case .accessoryCorner:
            ZStack {
                AccessoryWidgetBackground()
                Text(count)
                    .font(.system(size: 22, weight: .bold, design: .rounded))
                    .minimumScaleFactor(0.5)
                    .foregroundStyle(tint)
            }
            .widgetLabel(items.isEmpty ? "lpm" : (items.count == 1 ? "needs you" : "need you"))
        case .accessoryInline:
            Text("lpm: \(items.isEmpty ? inlineNothing : entry.glance?.needYou ?? "")")
        default:
            rectangle
        }
    }

    private var rectangle: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(items.isEmpty ? "LPM" : "LPM · \(entry.glance?.needYou.uppercased() ?? "")")
                .font(.caption2.weight(.bold))
                .foregroundStyle(tint)
                .widgetAccentable()
            if let first = items.first {
                Text(first.title)
                    .font(.headline)
                    .lineLimit(1)
                if let updated = entry.glance?.updated, entry.stale {
                    Text("Updated \(Text(updated, style: .relative)) ago")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                } else {
                    Text(first.headline)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
            } else {
                Text(nothing)
                    .font(.headline)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
