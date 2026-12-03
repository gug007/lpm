import SwiftUI

/// On the key bar while a tab shows its conversation: how much of the agent's context
/// window is left, which the terminal's status line says and the conversation
/// otherwise wouldn't. Its card says the rest.
struct ComposerContextRing: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource

    var body: some View {
        if let meter = model.conversationMeter(source) {
            ConversationMeterButton(meter: meter) {
                HStack(spacing: 5) {
                    ContextRing(usage: meter.usage)
                    Text("\(meter.usage.left)%")
                        .font(.system(size: 13, weight: .medium))
                        .monospacedDigit()
                }
                .padding(.horizontal, 9)
                .frame(height: 32)
                .background(Color(.tertiarySystemFill))
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
            .buttonStyle(.plain)
            .foregroundStyle(meter.usage.tint(.secondary, text: true))
            .accessibilityLabel("Context \(meter.usage.left)% left")
        }
    }
}
