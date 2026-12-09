import SwiftUI

/// Who is waiting and for how long, in the one amber the card keeps, with the way to
/// the terminal for a question the list can't answer, or, for one it can, its screen
/// to look at: the desktop's ConversationAskHeader.
struct ConversationAskHeader: View {
    let agent: String
    /// A question is read off the screen; without one, the agent only needs you.
    let asking: Bool
    /// Millis: when the agent began waiting.
    let since: Int?
    let open: () -> Void
    /// The terminal's screen shown under the question, in place of the way there.
    var screen: Binding<Bool>? = nil

    var body: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(Color.orange)
                .frame(width: 7, height: 7)
                .padding(3)
                .background(Color.orange.opacity(0.18), in: Circle())
                .accessibilityHidden(true)
            Text(asking ? "\(agent) is asking" : "\(agent) needs you")
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .lineLimit(1)
            if let since {
                HStack(spacing: 0) {
                    Text("· waiting ")
                    ElapsedText(since: since, until: nil)
                }
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .fixedSize()
            }
            Spacer(minLength: 8)
            if let screen {
                Button { screen.wrappedValue.toggle() } label: {
                    HStack(spacing: 4) {
                        Label("Screen", systemImage: "apple.terminal")
                        Image(systemName: "chevron.down")
                            .imageScale(.small)
                            .rotationEffect(.degrees(screen.wrappedValue ? 180 : 0))
                    }
                    .fontWeight(.medium)
                }
                .buttonStyle(.borderless)
                .foregroundStyle(.secondary)
                .fixedSize()
                .accessibilityLabel("Terminal Screen")
                .accessibilityValue(screen.wrappedValue ? "Shown" : "Hidden")
            } else {
                Button(action: open) {
                    Label("Terminal", systemImage: "apple.terminal")
                        .fontWeight(.medium)
                }
                .buttonStyle(.borderless)
                .foregroundStyle(.secondary)
                .fixedSize()
            }
        }
        .font(.footnote)
    }
}
