import SwiftUI

/// One line of a diff, its number before it, tinted by how it changed, and the
/// words that changed marked darker when `span` says which. Its code alone can be
/// selected, without the number and the sign. With `wraps`, a long line goes on under
/// its own code.
struct ConversationDiffLineView: View {
    let row: ConversationDiffRow
    /// The UTF-16 offsets of the part of the line that changed.
    var span: Range<Int>?
    var wraps = false
    @ScaledMetric(relativeTo: .caption) private var gutter: CGFloat = 30

    var body: some View {
        switch row {
        case .hunk(let line, let section):
            band(ConversationDiffRow.hunkLabel(line: line, section: section))
                .background(Color.primary.opacity(0.06))
        case .note(let text):
            band(text)
        case .code(let change, let text, let old, let new):
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                Text((new ?? old).map(String.init) ?? "")
                    .monospacedDigit()
                    .foregroundStyle(Self.gutterTone(change))
                    .frame(width: gutter, alignment: .trailing)
                    .padding(.trailing, 10)
                Text(Self.sign(change))
                Text(marked(change, text))
                    .textSelection(.enabled)
                    .padding(.trailing, 10)
            }
            .lineLimit(wraps ? nil : 1)
            .fixedSize(horizontal: !wraps, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Self.rowTone(change))
        }
    }

    private func band(_ text: String) -> some View {
        Text(text)
            .foregroundStyle(.secondary)
            .lineLimit(wraps ? nil : 1)
            .fixedSize(horizontal: !wraps, vertical: true)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func marked(_ change: ConversationDiffRow.Change, _ text: String) -> AttributedString {
        let ns = text as NSString
        guard let span, span.lowerBound >= 0, span.upperBound <= ns.length, change != .ctx else {
            return AttributedString(text)
        }
        var word = AttributedString(ns.substring(with: NSRange(location: span.lowerBound, length: span.count)))
        word.backgroundColor = (change == .add ? Color.green : Color.red).opacity(0.32)
        var line = AttributedString(ns.substring(to: span.lowerBound))
        line += word
        line += AttributedString(ns.substring(from: span.upperBound))
        return line
    }

    private static func sign(_ change: ConversationDiffRow.Change) -> String {
        switch change {
        case .add: "+ "
        case .del: "− "
        case .ctx: "  "
        }
    }

    private static func rowTone(_ change: ConversationDiffRow.Change) -> Color {
        switch change {
        case .add: return Color.green.opacity(0.14)
        case .del: return Color.red.opacity(0.14)
        case .ctx: return .clear
        }
    }

    private static func gutterTone(_ change: ConversationDiffRow.Change) -> Color {
        switch change {
        case .add: return .green
        case .del: return .red
        case .ctx: return .secondary
        }
    }
}
