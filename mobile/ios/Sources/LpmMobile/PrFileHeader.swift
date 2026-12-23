import SwiftUI

/// A pull request file's bar in Files changed: its status, name over folder and +N −M,
/// how many notes you left on it, and its Viewed mark. Tapping it folds the file.
struct PrFileHeader: View {
    let file: PrFile
    let notes: Int
    let folded: Bool
    let viewed: Bool
    let changedSinceViewed: Bool
    let onToggle: () -> Void
    let onToggleViewed: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Button(action: onToggle) {
                HStack(spacing: 8) {
                    Image(systemName: "chevron.down")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.secondary)
                        .rotationEffect(.degrees(folded ? -90 : 0))
                    GitStatusBadge(status: file.status)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(file.name)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Color.primary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                        detailLine
                    }
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(folded ? "Shows the file's changes" : "Hides the file's changes")
            TogglePill(label: "Viewed", icon: viewed ? "checkmark.circle.fill" : "circle",
                       tint: .green, on: viewed, action: onToggleViewed)
        }
        .textCase(nil)
    }

    private var detailLine: some View {
        HStack(spacing: 6) {
            if changedSinceViewed {
                Text("Changed since viewed")
                    .foregroundStyle(.orange)
                    .lineLimit(1)
            } else if !file.directory.isEmpty {
                Text(file.directory)
                    .foregroundStyle(Color.secondary)
                    .lineLimit(1)
                    .truncationMode(.head)
            }
            DiffStat(added: file.additions, removed: file.deletions)
                .fixedSize()
            if notes > 0 {
                HStack(spacing: 3) {
                    Image(systemName: "text.bubble.fill")
                    Text("\(notes)")
                }
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .fixedSize()
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(notes == 1 ? "1 note" : "\(notes) notes")
            }
        }
        .font(.caption)
    }
}
