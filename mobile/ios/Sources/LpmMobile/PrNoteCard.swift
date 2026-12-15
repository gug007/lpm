import SwiftUI

/// Your note under the line it's on, waiting to go with the review. Tap to edit.
struct PrNoteCard: View {
    let note: PrLineNote
    let onEdit: () -> Void

    var body: some View {
        Button(action: onEdit) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Your note")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.orange)
                Text(note.body)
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
        .accessibilityLabel("Your note on line \(note.line): \(note.body)")
        .accessibilityHint("Edits it")
    }
}
