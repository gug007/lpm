import SwiftUI

/// The amber line over the message box while what's in it is for the agent's question:
/// what it goes as, the ways to send it, and a way out that keeps what's written. The
/// desktop's ComposerAskLine.
struct ComposerAskLine<Ways: View>: View {
    let what: String
    let about: String
    /// What the cross does.
    let close: String
    var lines = 1
    let onClose: () -> Void
    @ViewBuilder let ways: () -> Ways

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Image(systemName: "pencil.line")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.orange)
                    .accessibilityHidden(true)
                (Text(what).fontWeight(.medium).foregroundColor(.orange)
                    + Text(about.isEmpty ? "" : " · \(about)").foregroundColor(.secondary))
                    .font(.footnote)
                    .lineLimit(lines)
                    .padding(.vertical, 5)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 28, height: 28)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(close)
            }
            ways()
        }
        .padding(.leading, 10)
        .padding(.trailing, 4)
        .padding(.vertical, 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
