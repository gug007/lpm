import SwiftUI

/// A past conversation that says the words searched for: its title, when it
/// last ran, and where it says them, each with who said it.
struct ChatSearchRow: View {
    let chat: ChatSearchChat
    let onOpen: () -> Void

    private var provider: ProviderMeta { providerMeta(chat.session.provider) }

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Circle()
                        .fill(provider.color)
                        .frame(width: 7, height: 7)
                    Text(chat.session.title)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    if let time = agentSessionTime(chat.session.updatedAt) {
                        Text(time)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                ForEach(Array(chat.found.enumerated()), id: \.offset) { _, place in
                    snippet(place)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
            }
            .padding(.vertical, 3)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func snippet(_ place: ChatSearchPlace) -> Text {
        let who = place.saidBy == "prompt" ? "You" : provider.short
        let match = Text(place.found).foregroundStyle(.primary).bold()
        return Text("\(Text("\(who): ").foregroundStyle(.tertiary))\(place.before)\(match)\(place.after)")
    }
}
