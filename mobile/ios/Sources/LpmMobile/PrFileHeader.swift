import SwiftUI

/// A pull request file's bar in Files changed: its status, name over folder, how
/// many notes you left on it and its +N −M. Tapping it folds the file.
struct PrFileHeader: View {
    let file: PrFile
    let notes: Int
    let folded: Bool
    let onToggle: () -> Void

    var body: some View {
        Button(action: onToggle) {
            HStack(spacing: 8) {
                Image(systemName: "chevron.down")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .rotationEffect(.degrees(folded ? -90 : 0))
                GitStatusBadge(status: file.status)
                VStack(alignment: .leading, spacing: 1) {
                    Text(file.name)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    if !file.directory.isEmpty {
                        Text(file.directory)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.head)
                    }
                }
                Spacer(minLength: 8)
                if notes > 0 {
                    Label("\(notes)", systemImage: "text.bubble.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.orange)
                        .accessibilityLabel(notes == 1 ? "1 note" : "\(notes) notes")
                }
                DiffStat(added: file.additions, removed: file.deletions)
            }
            .padding(.vertical, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .textCase(nil)
        .accessibilityHint(folded ? "Shows the file's changes" : "Hides the file's changes")
    }
}
