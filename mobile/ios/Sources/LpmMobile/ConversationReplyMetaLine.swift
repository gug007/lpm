import SwiftUI

/// Beside a finished turn's reply actions, on one line: how long the turn took, the
/// files it changed, which open their list under the reply, the model and level that
/// wrote it, the tokens it took and what they'd cost at API prices, and when it came,
/// as `ConversationReplyMeta.tagged` says them and the reader chose to see them. A
/// tap on the line shows it all.
struct ConversationReplyMetaLine<Details: View>: View {
    let parts: [(item: ReplyFooterItem, text: String)]
    var changes: ConversationChanges?
    var filesOpen = false
    var onFiles: () -> Void = {}
    @ViewBuilder let details: () -> Details
    @State private var showsDetails = false

    var body: some View {
        if !parts.isEmpty {
            HStack(spacing: 4) {
                ForEach(Array(parts.enumerated()), id: \.offset) { i, part in
                    if i > 0 { Text("·").accessibilityHidden(true) }
                    if part.item == .files, let changes {
                        Button(action: onFiles) {
                            HStack(spacing: 3) {
                                Text(part.text)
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
                    } else {
                        Text(part.text)
                    }
                }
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
}
