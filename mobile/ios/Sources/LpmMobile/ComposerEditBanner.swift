import SwiftUI

/// Over the message box while it edits a sent Claude Code prompt: which one, that
/// Send rewinds to before it, and a way out that keeps what's written.
struct ComposerEditBanner: View {
    let editing: ComposerEditing
    let onCancel: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "pencil")
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
                .accessibilityHidden(true)
            (Text(editing.title).fontWeight(.medium).foregroundColor(.primary)
                + Text(" · \(ComposerEditing.note)").foregroundColor(.secondary))
                .font(.footnote)
                .lineLimit(2)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityLabel(editing.line)
            Button(action: onCancel) {
                Text("Cancel")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.secondary)
                    .frame(minHeight: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 2)
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
