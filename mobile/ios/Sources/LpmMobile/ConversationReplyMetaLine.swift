import SwiftUI

/// Beside a finished turn's reply actions, on one line: how long the turn took, the
/// files it changed, which open their list under the reply, the model and level that
/// wrote it, the tokens it took and what they'd cost at API prices, and when it came,
/// as `ConversationReplyMeta.tagged` says them and the reader chose to see them. A
/// tap on the line shows it all. Undo comes right after the files, the ones it takes
/// back, and stays when every detail is turned off.
struct ConversationReplyMetaLine<Details: View>: View {
    @Environment(AppModel.self) private var model
    @Environment(\.readerToggles) private var readerToggles
    let parts: [(item: ReplyFooterItem, text: String)]
    var changes: ConversationChanges?
    var filesOpen = false
    var onFiles: () -> Void = {}
    var undo: ConversationUndoTurnButton?
    @ViewBuilder let details: () -> Details
    @State private var showsDetails = false

    var body: some View {
        let undo = model.canUndoTurn ? self.undo : nil
        if !parts.isEmpty || undo != nil {
            let split = undo == nil ? parts.count : parts.prefix { $0.item == .worked || $0.item == .files }.count
            HStack(spacing: 4) {
                run(parts[..<split])
                if let undo {
                    undo
                    if split < parts.count { dot }
                }
                run(parts[split...])
            }
            .font(.caption)
            .foregroundStyle(.tertiary)
            .lineLimit(1)
            .frame(minHeight: 28)
            .contentShape(Rectangle())
            .onTapGesture { showsDetails = true }
            .accessibilityAction(named: "Details") { showsDetails = true }
            .popover(isPresented: $showsDetails) {
                details()
                    .padding(14)
                    .presentationCompactAdaptation(.popover)
            }
        }
    }

    private var dot: some View { Text("·").accessibilityHidden(true) }

    private func run(_ parts: ArraySlice<(item: ReplyFooterItem, text: String)>) -> some View {
        ForEach(Array(parts.enumerated()), id: \.offset) { i, part in
            if i > 0 { dot }
            if part.item == .files, let changes {
                filesButton(part.text, changes)
            } else {
                Text(part.text)
            }
        }
    }

    private func filesButton(_ text: String, _ changes: ConversationChanges) -> some View {
        Button {
            readerToggles(opens: !filesOpen)
            onFiles()
        } label: {
            HStack(spacing: 3) {
                Text(text)
                DiffStat(added: changes.added, removed: changes.removed)
                Image(systemName: filesOpen ? "chevron.up" : "chevron.down")
                    .font(.system(size: 8, weight: .semibold))
            }
            .fixedSize()
            .frame(minHeight: 28)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityValue(filesOpen ? "Expanded" : "Collapsed")
    }
}
