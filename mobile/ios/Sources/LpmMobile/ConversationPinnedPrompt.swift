import SwiftUI

/// The prompt of the turn being read, once it has gone off the top: one line across
/// the top of the conversation, and a tap goes back to it. The desktop's
/// ConversationPinnedPrompt.
struct ConversationPinnedPrompt: View {
    let text: String
    let at: Date?
    let onShow: () -> Void

    var body: some View {
        Button(action: onShow) {
            HStack(spacing: 8) {
                Image(systemName: "arrow.up")
                    .imageScale(.small)
                    .foregroundStyle(.tertiary)
                Text(Self.said(text))
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let at {
                    Text(at, format: .dateTime.hour().minute())
                        .font(.caption)
                        .foregroundStyle(.tertiary)
                        .monospacedDigit()
                }
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(.horizontal, 16)
            .frame(maxWidth: 680, minHeight: Self.minHeight)
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .background(.bar)
        .overlay(alignment: .bottom) { Divider() }
        .accessibilityLabel("Back to the prompt: \(Self.said(text))")
    }

    private static let minHeight: CGFloat = 34

    /// Where a row brought to the top lands, under the bar at text size `size`: the row
    /// there is the one being read, so going back to the pinned prompt never pins the
    /// one before.
    static func room(_ size: DynamicTypeSize) -> CGFloat {
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(size))
        let line = UIFont.preferredFont(forTextStyle: .footnote, compatibleWith: traits).lineHeight
        return max(minHeight, line.rounded(.up)) + 6
    }

    /// Of `rows`, the prompt of the turn the row `top` at the top of the screen is in,
    /// once that prompt is wholly above it: none while a prompt is the top row.
    static func prompt(_ rows: [ConversationRow], top: String?) -> (row: String, text: String, at: Date?)? {
        guard let top, let at = rows.firstIndex(where: { $0.id == top }), at > 0 else { return nil }
        if case .item(let item) = rows[at], case .prompt = item.kind { return nil }
        for row in rows[..<at].reversed() {
            if case .item(let item) = row, case .prompt(let text, _) = item.kind { return (row.id, text, item.at) }
        }
        return nil
    }

    /// A prompt's own words on one line, without the lines it quotes.
    static func said(_ text: String) -> String {
        let own = text.split(separator: "\n", omittingEmptySubsequences: false)
            .filter { !$0.trimmingCharacters(in: .whitespaces).hasPrefix(">") }
            .joined(separator: " ")
        let words = own.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? text : own
        return words.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }
}

/// The row at the top of the conversation, kept out of the conversation's own state
/// so scrolling draws only the pinned prompt again.
@Observable
final class ConversationTopRow {
    var row: String?
}

/// Over the top of the conversation, the prompt of the turn whose row is at the top;
/// `onShow` goes to that prompt's row.
struct ConversationPinnedPromptOver: View {
    let rows: [ConversationRow]
    let top: ConversationTopRow
    let onShow: (String) -> Void

    var body: some View {
        if let pinned = ConversationPinnedPrompt.prompt(rows, top: top.row) {
            ConversationPinnedPrompt(text: pinned.text, at: pinned.at) { onShow(pinned.row) }
        }
    }
}
