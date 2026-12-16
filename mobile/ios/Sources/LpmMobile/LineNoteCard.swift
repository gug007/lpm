import SwiftUI

/// Your note under the line it's on, waiting to be sent. Tap to edit.
struct LineNoteCard: View {
    let title: String
    let text: String
    /// The line it's about, for a note that isn't drawn under it.
    var code: String?
    let spoken: String
    let onEdit: () -> Void

    var body: some View {
        Button(action: onEdit) {
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.orange)
                if let code, !code.isEmpty {
                    Text(code)
                        .font(Font(DiffTypography.codeFont))
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
                Text(text)
                    .font(.subheadline)
                    .foregroundStyle(.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(Color.orange.opacity(0.35)))
            .padding(.leading, 36)
            .padding(.trailing, 10)
            .padding(.vertical, 4)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
        .accessibilityHint("Edits it")
    }
}
