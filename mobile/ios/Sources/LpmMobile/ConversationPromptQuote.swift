import SwiftUI

/// The reply lines quoted in a prompt came from.
struct ConversationQuoteSource: Equatable {
    let id: String
    let at: Date?
    let agent: String

    /// Enough of a quote to find it by.
    private static let quoteChars = 120

    /// The newest reply before `prompt` holding `quote`, read as words.
    static func find(_ quote: String, before prompt: String, in items: [ConversationItem],
                     agent: String) -> ConversationQuoteSource? {
        let want = String(squash(quote).prefix(quoteChars))
        guard !want.isEmpty else { return nil }
        let end = items.firstIndex { $0.id == prompt } ?? items.endIndex
        for item in items[..<end].reversed() {
            if case .text(let text) = item.kind, squash(text).contains(want) {
                return ConversationQuoteSource(id: item.id, at: item.at, agent: agent)
            }
        }
        return nil
    }

    private static func squash(_ text: String) -> String {
        MarkdownText.plainText(text).split(whereSeparator: \.isWhitespace).joined(separator: " ").lowercased()
    }
}

/// Where the replies prompt `prompt` quotes are looked for: the entries before it.
struct ConversationQuoteLookup: Equatable {
    let items: [ConversationItem]
    let prompt: String
    let agent: String

    func source(_ quote: String) -> ConversationQuoteSource? {
        ConversationQuoteSource.find(quote, before: prompt, in: items, agent: agent)
    }
}

/// Lines quoted from a reply, as an inset that names the reply and goes back to
/// it when it's still in the conversation.
struct ConversationPromptQuote: View {
    let text: String
    var source: ConversationQuoteSource?
    var onShow: ((String) -> Void)?

    var body: some View {
        if let source, let onShow {
            Button { onShow(source.id) } label: { inset }
                .buttonStyle(.plain)
                .accessibilityHint("Shows the reply")
        } else {
            inset
        }
    }

    private var inset: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: "arrowshape.turn.up.left")
                if let source {
                    Text(source.agent)
                    if let at = source.at {
                        Text("·")
                        Text(at, format: .dateTime.hour().minute())
                    }
                } else {
                    Text("Quote")
                }
            }
            .font(.caption2)
            .foregroundStyle(.secondary)
            Text(text)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Color(.systemBackground).opacity(0.55), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
