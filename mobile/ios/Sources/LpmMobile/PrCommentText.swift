import SwiftUI

/// Someone's words in a review comment, cut at `lines` until "Show more" opens them.
/// The button is there only when something is really cut.
struct PrCommentText: View {
    let text: Text
    let author: String
    let lines: Int

    @State private var open = false
    @State private var cutHeight: CGFloat = 0
    @State private var fullHeight: CGFloat = 0

    private var cut: Bool { Self.isCut(cutHeight, of: fullHeight) }

    /// A point apart is only rounding.
    static func isCut(_ shown: CGFloat, of full: CGFloat) -> Bool { full > shown + 1 }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            text
                .lineLimit(open ? nil : lines)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(alignment: .topLeading) { measures }
            if cut {
                Button(open ? "Show less" : "Show more") {
                    withAnimation(.easeOut(duration: 0.2)) { open.toggle() }
                }
                .font(.footnote.weight(.medium))
                .accessibilityLabel(Self.label(open: open, author: author))
            }
        }
    }

    static func label(open: Bool, author: String) -> String {
        "Show \(open ? "less" : "more") of \(author)'s comment"
    }

    /// The text's height cut and whole, at the width it has, never drawn.
    private var measures: some View {
        ZStack(alignment: .topLeading) {
            text.lineLimit(lines).fixedSize(horizontal: false, vertical: true)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { cutHeight = $0 }
            text.fixedSize(horizontal: false, vertical: true)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fullHeight = $0 }
        }
        .hidden()
    }
}
