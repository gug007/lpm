import SwiftUI

/// How many messages the chat has pinned, on the prompt line: a tap lists them, to go to
/// or unpin. It turns while a pin's message is loaded back to. The desktop's
/// ConversationPinsChip.
struct ConversationPinsChip: View {
    let placed: [PlacedPin]
    let pinning: ConversationPinning
    let onGo: (PlacedPin) -> Void
    let onUnpin: (String) -> Void
    @State private var listed = false

    var body: some View {
        Button { listed = true } label: {
            HStack(spacing: 4) {
                if pinning.finding != nil {
                    ProgressView().controlSize(.mini).accessibilityLabel("Finding the message")
                }
                Text(placed.count == 1 ? "1 pin" : "\(placed.count) pins")
                    .font(.caption.weight(.medium))
                    .monospacedDigit()
            }
            .padding(.horizontal, 9)
            .padding(.vertical, 3)
            .background(Color.primary.opacity(0.09), in: Capsule())
            .fixedSize()
            .frame(minHeight: 34)
            .contentShape(Rectangle())
        }
        .popover(isPresented: $listed, arrowEdge: .top) {
            ConversationPinsList(placed: placed, onGo: { pin in
                listed = false
                onGo(pin)
            }, onUnpin: onUnpin)
            .presentationCompactAdaptation(.popover)
        }
    }
}
