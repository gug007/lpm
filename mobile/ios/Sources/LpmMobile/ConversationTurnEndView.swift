import SwiftUI

/// Under a finished turn: how long the agent worked, and the files it changed, each
/// opening the file.
struct ConversationTurnEndView: View {
    let end: ConversationTurnEnd
    let onOpenPath: (String) -> Void
    @State private var expanded = false

    private static let folded = 5

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let worked = end.worked {
                Label("Worked \(formatDuration(Int(worked.rounded())))", systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if let changes = end.changes { card(changes) }
        }
    }

    private func card(_ changes: ConversationChanges) -> some View {
        let shown = expanded ? changes.files : Array(changes.files.prefix(Self.folded))
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text(changes.files.count == 1 ? "1 file changed" : "\(changes.files.count) files changed")
                    .font(.subheadline.weight(.semibold))
                Spacer(minLength: 8)
                DiffStat(added: changes.added, removed: changes.removed)
            }
            .frame(minHeight: 36)
            .accessibilityElement(children: .combine)
            ForEach(shown) { file in
                Divider()
                Button { onOpenPath(file.path) } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "doc.text")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        Text(file.name)
                            .font(.system(.subheadline, design: .monospaced))
                            .lineLimit(1)
                            .truncationMode(.middle)
                        Spacer(minLength: 8)
                        DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                        Image(systemName: "chevron.right")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                    .frame(minHeight: 40)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Opens the file")
            }
            if changes.files.count > Self.folded {
                Divider()
                Button(expanded ? "Show Less" : "Show All \(changes.files.count) Files") { expanded.toggle() }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .buttonStyle(.plain)
                    .frame(minHeight: 36)
            }
        }
        .padding(.horizontal, 12)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
