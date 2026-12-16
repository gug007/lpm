import SwiftUI

/// In the message box while a tab shows its conversation: how much of the agent's
/// context window is left, which the terminal's status line says and the conversation
/// otherwise wouldn't. Its card says the rest. `shown` is whether there's a reading.
struct ComposerContextRing: View {
    /// The room it takes in the message box, and takes beside a one-line message.
    static let width: CGFloat = 60
    static let ringWidth: CGFloat = 30

    @Environment(AppModel.self) private var model
    let source: AnswerSource
    /// Only the ring, where a message needs the room.
    let ringOnly: Bool
    let shown: (Bool) -> Void

    var body: some View {
        let meter = model.conversationMeter(source)
        HStack(spacing: 0) {
            if let meter { button(meter) }
        }
        .onChange(of: meter != nil, initial: true) { _, has in shown(has) }
        .onDisappear { shown(false) }
    }

    private func button(_ meter: ConversationMeter) -> some View {
        ConversationMeterButton(meter: meter) {
            HStack(spacing: 5) {
                ContextRing(usage: meter.usage)
                if !ringOnly {
                    Text("\(meter.usage.left)%")
                        .font(.system(size: 13, weight: .medium))
                        .monospacedDigit()
                        .lineLimit(1)
                        .fixedSize()
                }
            }
            .frame(width: ringOnly ? Self.ringWidth : Self.width, height: 36)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(meter.usage.tint(.secondary, text: true))
        .accessibilityLabel("Context \(meter.usage.left)% left")
    }
}
