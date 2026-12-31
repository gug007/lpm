import SwiftUI
import UIKit

/// Monospaced output wrapped to the width it's given, the rest of a long line set in
/// under its start. Its words select, and copy with the lines as they were printed.
struct WrappedLogText: View {
    let text: String
    var style: UIFont.TextStyle = .caption1

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(LogText.slices(text).enumerated()), id: \.offset) { _, slice in
                WrappedLogSlice(text: slice, style: style)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// How many letters in the rest of `line` starts, a little past the line's own
    /// start; a deep one goes no further, to keep room for the words.
    static func hang(_ line: String) -> Int {
        let start = line.prefix(while: \.isWhitespace).reduce(0) { $0 + ($1 == "\t" ? 4 : 1) }
        return min(start, 8) + 2
    }

    static func attributed(_ text: String, font: UIFont) -> NSAttributedString {
        let letter = ("0" as NSString).size(withAttributes: [.font: font]).width
        let result = NSMutableAttributedString()
        let lines = text.components(separatedBy: "\n")
        for (at, line) in lines.enumerated() {
            let paragraph = NSMutableParagraphStyle()
            paragraph.headIndent = letter * CGFloat(hang(line))
            paragraph.defaultTabInterval = letter * 4
            paragraph.tabStops = []
            result.append(NSAttributedString(string: at < lines.count - 1 ? line + "\n" : line, attributes: [
                .font: font, .foregroundColor: UIColor.label, .paragraphStyle: paragraph,
            ]))
        }
        return result
    }
}

private struct WrappedLogSlice: UIViewRepresentable {
    let text: String
    let style: UIFont.TextStyle
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    func makeUIView(context: Context) -> UITextView {
        .readOnly()
    }

    func updateUIView(_ view: UITextView, context: Context) {
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(dynamicTypeSize))
        let size = UIFont.preferredFont(forTextStyle: style, compatibleWith: traits).pointSize
        let shown = WrappedLogText.attributed(text, font: .monospacedSystemFont(ofSize: size, weight: .regular))
        // Set again only when it changed: setting it drops the reader's selection.
        if view.attributedText != shown { view.attributedText = shown }
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UITextView, context: Context) -> CGSize? {
        uiView.fitted(to: proposal)
    }
}
