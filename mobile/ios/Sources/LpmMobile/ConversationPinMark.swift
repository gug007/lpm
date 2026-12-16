import SwiftUI

/// A pinned message's pin in the margin to its left, level with its first line, and the
/// tint over it for a moment when a pin leads to it.
struct ConversationPinMark: View {
    @Environment(ConversationPinning.self) private var pinning: ConversationPinning?
    let message: PinnableMessage?
    /// How far under the message's top its first line is.
    var top: CGFloat = 5
    /// How far to its left the pin starts.
    var aside: CGFloat = 14

    var body: some View {
        if let pinning, let message {
            ZStack(alignment: .topLeading) {
                if let arrived = pinning.arrived, message.ids.contains(arrived.id) {
                    ConversationPinArrival().id(arrived)
                }
                if let held = pinning.held(message.ids) {
                    Image(systemName: "pin.fill")
                        .font(.system(size: 9))
                        .foregroundStyle(Color.accentColor)
                        .frame(width: 12)
                        .offset(x: -aside, y: top)
                        .accessibilityLabel("Pinned")
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                        .overlay(alignment: .top) { ConversationPinTop(id: held) }
                        // Where it starts tells which pin the bar shows (PlacedPin.shown).
                        .onGeometryChange(for: Bool.self) { $0.frame(in: .scrollView).minY < ConversationPinsBar.room - 2 }
                            action: { pinning.place(held, above: $0) }
                }
            }
            .allowsHitTesting(false)
        }
    }
}

/// Marks where a pinned message starts, to scroll to.
struct ConversationPinTop: View {
    let id: String

    var body: some View {
        Color.clear
            .frame(height: 1)
            .id(Self.id(id))
    }

    static func id(_ pin: String) -> String { "pin-top:\(pin)" }
}

/// The tint a message arrives under, which fades away.
private struct ConversationPinArrival: View {
    @State private var faded = false

    var body: some View {
        RoundedRectangle(cornerRadius: 12, style: .continuous)
            .fill(Color.accentColor.opacity(0.18))
            .padding(.horizontal, -8)
            .padding(.vertical, -6)
            .opacity(faded ? 0 : 1)
            .onAppear { withAnimation(.easeOut(duration: 1.2).delay(0.7)) { faded = true } }
            .accessibilityHidden(true)
    }
}
