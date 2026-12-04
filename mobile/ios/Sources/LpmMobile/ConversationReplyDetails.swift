import SwiftUI

/// Everything a finished turn came to, for the card a tap on its reply's line opens:
/// how long it worked, what wrote it, what it took and would cost, when it replied,
/// and the files it changed. The desktop's ConversationReplyDetails.
struct ConversationReplyDetails: View {
    let meta: ConversationReplyMeta
    let provider: String
    var options: [AgentOption]?

    private static let shownFiles = 6

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: 12, verticalSpacing: 4) {
                ForEach(rows, id: \.label) { row in
                    GridRow {
                        Text(row.label).foregroundStyle(.secondary)
                        Text(row.value)
                    }
                }
            }
            if let changes = meta.changes {
                Divider()
                VStack(alignment: .leading, spacing: 3) {
                    HStack {
                        Text(changes.files.count == 1 ? "1 file changed" : "\(changes.files.count) files changed")
                            .foregroundStyle(.secondary)
                        Spacer(minLength: 12)
                        DiffStat(added: changes.added, removed: changes.removed)
                    }
                    ForEach(changes.files.prefix(Self.shownFiles)) { file in
                        HStack {
                            Text(file.name).font(.system(.footnote, design: .monospaced)).lineLimit(1)
                            Spacer(minLength: 12)
                            DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                        }
                    }
                    if changes.files.count > Self.shownFiles {
                        Text("and \(changes.files.count - Self.shownFiles) more").foregroundStyle(.secondary)
                    }
                }
            }
        }
        .font(.footnote)
        .fixedSize(horizontal: false, vertical: true)
        .frame(minWidth: 240, maxWidth: 320, alignment: .leading)
    }

    private var rows: [(label: String, value: String)] {
        var rows: [(label: String, value: String)] = []
        if let worked = meta.worked { rows.append(("Worked", formatDuration(Int(worked.rounded())))) }
        let parts = Dictionary(meta.tagged(provider: provider, options: options).map { ($0.item, $0.text) },
                               uniquingKeysWith: { first, _ in first })
        if let model = parts[.model], let id = meta.turn?.model {
            rows.append(("Model", model == id ? model : "\(model) · \(id)"))
        }
        if let effort = parts[.effort] { rows.append(("Reasoning", effort)) }
        if let tokens = meta.turn?.tokens, tokens.outputTokens > 0 {
            let fresh = max(0, tokens.inputTokens - tokens.cacheReadInputTokens)
            let said = ["\(tokenCount(tokens.outputTokens)) written", "\(tokenCount(fresh)) read new"]
                + (tokens.cacheReadInputTokens > 0 ? ["\(tokenCount(tokens.cacheReadInputTokens)) read from cache"] : [])
            rows.append(("Tokens", said.joined(separator: " · ")))
        }
        if let cost = parts[.cost] { rows.append(("Cost", "\(cost) at API prices")) }
        if let time = parts[.time] { rows.append(("Replied", time)) }
        return rows
    }
}
