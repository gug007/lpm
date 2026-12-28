import SwiftUI

/// A diff's lines one under the other, each on one line and scrolling sideways together,
/// or going on under their own code once the reader picks Wrap.
struct ConversationDiffFrame<Lines: View>: View {
    @ViewBuilder let lines: (_ wraps: Bool) -> Lines
    @AppStorage(CodeWrapButton.key) private var wraps = false

    var body: some View {
        Group {
            if wraps {
                stack
            } else {
                ScrollView(.horizontal, showsIndicators: false) { stack }
            }
        }
        .font(.system(.caption, design: .monospaced))
    }

    private var stack: some View {
        VStack(alignment: .leading, spacing: 0) {
            // At least the visible width, so a row's tint reaches the edge when every
            // line is shorter than it.
            if !wraps { Color.clear.frame(height: 0).containerRelativeFrame(.horizontal) }
            lines(wraps)
        }
        .padding(.vertical, 4)
    }
}
