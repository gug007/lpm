import SwiftUI

/// Over the message box while an agent's own chat shows: who a message goes to. One
/// at work gets it through Claude; one that's back can't take one, so it goes to
/// Claude itself. The desktop's ComposerAgentBanner.
struct ComposerAgentBanner: View {
    let agent: OpenAgent
    let onBack: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "at")
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
                .accessibilityHidden(true)
            (Text(agent.name).fontWeight(.medium).foregroundColor(.primary)
                + Text(agent.working ? " · Claude passes your message on" : " is back · your message goes to Claude")
                .foregroundColor(.secondary))
                .font(.footnote)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onBack) {
                Label("main", systemImage: "chevron.left")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.secondary)
                    .frame(minHeight: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Back to main")
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 2)
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
