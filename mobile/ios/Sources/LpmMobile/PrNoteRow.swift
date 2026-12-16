import SwiftUI

/// One verdict, line comment or reply: who, what and where, then what they wrote.
struct PrNoteRow: View {
    let note: PrDiscussion.Note

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(note.author).font(.subheadline.weight(.semibold))
                if let verdict = note.verdict {
                    Text(verdict)
                        .font(.caption.weight(.medium))
                        .foregroundStyle(note.state == "CHANGES_REQUESTED" ? .orange
                                         : note.state == "APPROVED" ? .green : .secondary)
                } else if let place = note.place {
                    Text(place).font(.caption.monospaced()).foregroundStyle(.secondary)
                        .lineLimit(1).truncationMode(.head)
                }
            }
            if !note.body.isEmpty {
                Text(note.body).font(.callout).textSelection(.enabled)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }
}
