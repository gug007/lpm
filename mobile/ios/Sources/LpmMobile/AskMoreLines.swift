import SwiftUI

/// How much of what a question is about is still out of view under its scroll.
enum AskLinesLeft {
    /// How tall the bar that says so is, at the default text size.
    static let bar: CGFloat = 24

    /// Lines `line` tall below a scroll `viewport` tall whose content ends at `bottom`,
    /// the ones the bar that says so covers among them; 0 at its end.
    static func count(bottom: CGFloat, viewport: CGFloat, line: CGFloat, bar: CGFloat = bar) -> Int {
        let hidden = bottom - viewport
        guard viewport > 0, hidden > 1 else { return 0 }
        return max(1, Int(((hidden + bar) / line).rounded(.up)))
    }
}

/// "21 more lines below", over the end of what's in view of a long command: a tap goes
/// to its end. The desktop's ConversationAskScroll.
struct AskMoreLines: View {
    let count: Int
    var bar = AskLinesLeft.bar
    let onEnd: () -> Void

    var body: some View {
        Button(action: onEnd) {
            HStack(spacing: 6) {
                Image(systemName: "arrow.down").imageScale(.small)
                Text(count == 1 ? "1 more line below" : "\(count) more lines below").monospacedDigit()
                Spacer(minLength: 0)
            }
            .font(.caption.weight(.semibold))
            .lineLimit(1)
            .padding(.horizontal, 10)
            .frame(height: bar)
            .background(.regularMaterial)
            .overlay(alignment: .top) { Divider() }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Goes to the end")
    }
}
