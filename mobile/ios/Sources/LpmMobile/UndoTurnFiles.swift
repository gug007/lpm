import SwiftUI

/// The files an undo puts back, with what the agent did to them: one it made goes, one
/// it deleted comes back. The names alone, but where two are the same. The desktop's
/// UndoTurnFiles.
struct UndoTurnFiles: View {
    let files: [UndoFile]
    let total: Int

    var body: some View {
        let names = UndoFile.names(files)
        let more = total - files.count
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(files.enumerated()), id: \.element.path) { index, file in
                if index > 0 { Divider() }
                HStack(spacing: 10) {
                    Text(names[index])
                        .font(.system(.footnote, design: .monospaced))
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if file.created {
                        Text("Deleted").foregroundStyle(.red)
                    } else if file.deleted {
                        Text("Restored").foregroundStyle(.green)
                    } else {
                        DiffStat(added: file.added, removed: file.removed)
                    }
                }
                .font(.footnote.weight(.medium))
                .frame(minHeight: 34)
                .accessibilityElement(children: .combine)
            }
            if more > 0 {
                Divider()
                Text("and \(more) more \(more == 1 ? "file" : "files")")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(minHeight: 34)
            }
        }
        .padding(.horizontal, 12)
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
