import SwiftUI

/// One line of a diff, its number before it, tinted by how it changed, and the
/// words that changed marked darker when `span` says which.
struct ConversationDiffLineView: View {
    let row: ConversationDiffRow
    /// The UTF-16 offsets of the part of the line that changed.
    var span: Range<Int>?
    @ScaledMetric(relativeTo: .caption) private var gutter: CGFloat = 30

    var body: some View {
        switch row {
        case .hunk(let line, let section):
            band(ConversationDiffRow.hunkLabel(line: line, section: section))
                .background(Color.primary.opacity(0.06))
        case .note(let text):
            band(text)
        case .code(let change, let text, let old, let new):
            HStack(spacing: 0) {
                Text((new ?? old).map(String.init) ?? "")
                    .monospacedDigit()
                    .foregroundStyle(Self.gutterTone(change))
                    .frame(width: gutter, alignment: .trailing)
                    .padding(.trailing, 10)
                Text(marked(change, text))
                    .padding(.trailing, 10)
            }
            .lineLimit(1)
            .fixedSize()
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Self.rowTone(change))
        }
    }

    private func band(_ text: String) -> some View {
        Text(text)
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func marked(_ change: ConversationDiffRow.Change, _ text: String) -> AttributedString {
        let sign: String
        switch change {
        case .add: sign = "+ "
        case .del: sign = "− "
        case .ctx: sign = "  "
        }
        var line = AttributedString(sign)
        let ns = text as NSString
        guard let span, span.lowerBound >= 0, span.upperBound <= ns.length, change != .ctx else {
            return line + AttributedString(text)
        }
        var word = AttributedString(ns.substring(with: NSRange(location: span.lowerBound, length: span.count)))
        word.backgroundColor = (change == .add ? Color.green : Color.red).opacity(0.32)
        line += AttributedString(ns.substring(to: span.lowerBound))
        line += word
        line += AttributedString(ns.substring(from: span.upperBound))
        return line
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
