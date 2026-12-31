import SwiftUI

/// A sound an answer made: its name and length. A tap plays it, as a video's does. One
/// that's gone from the Mac says so instead.
struct ConversationMediaSound: View {
    let media: ConversationMedia
    let onOpen: (String) -> Void

    var body: some View {
        let length = media.duration.flatMap { $0.isFinite && $0 > 0 ? AnswerVideo.clock($0) : nil }
        Button { onOpen(media.path) } label: {
            HStack(spacing: 12) {
                Image(systemName: "play.fill")
                    .font(.system(size: 12))
                    .foregroundStyle(Color(.systemBackground))
                    .offset(x: 1)
                    .frame(width: 32, height: 32)
                    .background(Circle().fill(.primary))
                Text(media.name)
                    .font(.subheadline)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let note = media.gone ? "Moved or deleted" : length {
                    Text(note)
                        .font(.footnote.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .layoutPriority(1)
                }
            }
            .padding(.leading, 10)
            .padding(.trailing, 16)
            .frame(minHeight: 52)
            .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .opacity(media.gone ? 0.6 : 1)
        }
        .buttonStyle(.plain)
        .disabled(media.gone)
        .accessibilityLabel(media.gone ? media.name : "Play \(media.name)")
        .accessibilityValue(media.gone ? "Moved or deleted" : length ?? "")
    }
}
