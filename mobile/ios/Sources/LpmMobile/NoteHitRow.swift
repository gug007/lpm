import SwiftUI

/// A note a search found: its words, its attachments found by name, and where and
/// when it was written. The desktop's NotesSearchHit.
struct NoteHitRow: View {
    let hit: NoteSearchHit
    /// The other project it's in.
    var projectLabel: String?
    let onOpen: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !hit.snippet.isEmpty {
                Text(hit.snippet)
                    .font(.system(size: 15))
                    .lineLimit(3)
            }
            ForEach(hit.files.indices, id: \.self) { i in
                HStack(spacing: 6) {
                    Image(systemName: "paperclip")
                        .foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                    Text(hit.files[i].name)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    Text(Int64(hit.files[i].size), format: .byteCount(style: .file))
                        .foregroundStyle(.secondary)
                        .fixedSize()
                }
                .font(.system(size: 13))
            }
            HStack(spacing: 6) {
                if let projectLabel {
                    Text(projectLabel)
                        .fontWeight(.semibold)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
                Text(hit.chatTitle.isEmpty ? "Untitled" : hit.chatTitle)
                    .fontWeight(.medium)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Spacer(minLength: 4)
                Text(noteTime(hit.ts))
                    .foregroundStyle(.tertiary)
            }
            .font(.system(size: 12))
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
        .onTapGesture(perform: onOpen)
    }
}

private let noteTimes: RelativeDateTimeFormatter = {
    let f = RelativeDateTimeFormatter()
    f.unitsStyle = .abbreviated
    return f
}()

/// `millis`, not seconds — every notes timestamp is unix milliseconds.
func noteTime(_ millis: Int) -> String {
    guard millis > 0 else { return "" }
    return noteTimes.localizedString(for: Date(timeIntervalSince1970: Double(millis) / 1000), relativeTo: Date())
}
