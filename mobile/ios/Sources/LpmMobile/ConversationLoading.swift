import SwiftUI

/// The shape of a conversation at the bottom of the screen, until the Mac sends it:
/// a prompt, a card of steps and the start of an answer.
struct ConversationLoading: View {
    private static let steps: [CGFloat] = [1, 1, 0.8]
    private static let lines: [CGFloat] = [0.94, 0.88, 0.56]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            bar(0.62, height: 34, alignment: .trailing)
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Self.steps.indices, id: \.self) { i in
                    bar(Self.steps[i], height: 32, radius: 8)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Self.lines.indices, id: \.self) { i in
                    bar(Self.lines[i], height: 12)
                }
            }
        }
        .shimmer()
        .frame(maxHeight: .infinity, alignment: .bottom)
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .frame(maxWidth: 680)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Loading the conversation")
        .waitIn()
    }

    private func bar(_ share: CGFloat, height: CGFloat, radius: CGFloat? = nil,
                     alignment: Alignment = .leading) -> some View {
        GeometryReader { geo in
            SkeletonBar(width: geo.size.width * share, height: height, radius: radius)
                .frame(maxWidth: .infinity, alignment: alignment)
        }
        .frame(height: height)
    }
}
