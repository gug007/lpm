import SwiftUI

/// The pinned message above where the reader is, across the top of the chat: a tap goes
/// to it, and again to the one before. A tick on the left for each pin, and the list
/// button shows them all. The desktop's ConversationPinsBar.
struct ConversationPinsBar: View {
    let placed: [PlacedPin]
    let rows: [ConversationRow]
    let top: ConversationTopRow
    let pinning: ConversationPinning
    let onGo: (PlacedPin) -> Void
    let onUnpin: (String) -> Void
    @State private var listed = false

    /// Where a row brought to the top lands, under the bar and what floats below it.
    static let room = ConversationViewSwitch.room

    var body: some View {
        if let at = PlacedPin.shown(placed, rows: rows, top: top.row, above: pinning.above) {
            let pin = placed[at].pin
            let count = "\(at + 1) of \(placed.count)"
            let below = pin.preview.isEmpty ? pin.when ?? "" : pin.preview
            HStack(spacing: 8) {
                Button { onGo(placed[at]) } label: {
                    HStack(spacing: 12) {
                        ConversationPinTicks(count: placed.count, current: at)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(pin.label).font(.footnote.weight(.semibold)).foregroundStyle(.primary)
                            if !below.isEmpty { Text(below).font(.caption).foregroundStyle(.secondary) }
                        }
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.vertical, 8)
                    .contentShape(Rectangle())
                }
                .accessibilityLabel("Go to pin \(count): \(pin.label)")
                if pinning.finding != nil {
                    ProgressView().controlSize(.small).accessibilityLabel("Finding the message")
                } else if placed.count > 1 {
                    Text(count).font(.caption).foregroundStyle(.secondary).monospacedDigit().accessibilityHidden(true)
                }
                Button { listed = true } label: {
                    Image(systemName: "list.bullet")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("All pins")
                .popover(isPresented: $listed, arrowEdge: .top) {
                    ConversationPinsList(placed: placed, shown: pin.id, onGo: { pin in
                        listed = false
                        onGo(pin)
                    }, onUnpin: onUnpin)
                    .presentationCompactAdaptation(.popover)
                }
            }
            .buttonStyle(.plain)
            .padding(.leading, 16)
            .padding(.trailing, 8)
            .frame(maxWidth: 680, minHeight: 48)
            .frame(maxWidth: .infinity)
            .background(.bar)
            .overlay(alignment: .bottom) { Divider() }
        }
    }
}

/// A tick for each pin, the one the bar shows in the accent color.
private struct ConversationPinTicks: View {
    let count: Int
    let current: Int

    var body: some View {
        // Past a dozen, gaps between the ticks would leave no room for the ticks.
        VStack(spacing: count > 12 ? 0 : 2) {
            ForEach(0..<count, id: \.self) { index in
                RoundedRectangle(cornerRadius: 1.5)
                    .fill(index == current ? Color.accentColor : Color.primary.opacity(0.25))
            }
        }
        .frame(width: 3, height: 32)
        .accessibilityHidden(true)
    }
}
