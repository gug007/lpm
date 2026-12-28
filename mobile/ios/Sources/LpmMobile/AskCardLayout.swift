import SwiftUI

extension EnvironmentValues {
    /// The most height a question pinned over the composer may take; nil where it
    /// scrolls with what's around it.
    @Entry var askRoom: CGFloat?
    /// The most height the list of agents may take, with a question under it; nil without one.
    @Entry var trayRoom: CGFloat?
}

/// A question's card, its parts one under the other. Over `room`, the part that
/// `yields`, what the question is about, gives up height to fit it, down to a few
/// lines, so the answers under it stay in view.
struct AskCardLayout: Layout {
    var spacing: CGFloat
    var room: CGFloat?

    private static let least: CGFloat = 96
    private static let share: CGFloat = 0.8
    /// The most height a question's card takes in a list of agents, so a long command
    /// leaves its answers a glance away.
    static let listRoom: CGFloat = 460
    /// How much of the chat the list of agents over a question takes at most.
    static let trayShare: CGFloat = 0.35

    /// The most height a question may take of a chat `height` tall with the agents'
    /// `tray` over it: past that, the composer slides under the keyboard.
    static func most(of height: CGFloat, tray: CGFloat) -> CGFloat {
        max(0, min(height * share, height - tray))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let heights = heights(width: proposal.width, subviews)
        let widest = subviews.map { $0.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil)).width }.max() ?? 0
        return CGSize(width: proposal.width ?? widest, height: heights.reduce(0, +) + gaps(subviews))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for (subview, height) in zip(subviews, heights(width: bounds.width, subviews)) {
            subview.place(at: CGPoint(x: bounds.minX, y: y), anchor: .topLeading,
                          proposal: ProposedViewSize(width: bounds.width, height: height))
            y += height + spacing
        }
    }

    private func gaps(_ subviews: Subviews) -> CGFloat { spacing * CGFloat(max(0, subviews.count - 1)) }

    private func heights(width: CGFloat?, _ subviews: Subviews) -> [CGFloat] {
        let natural = subviews.map { $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height }
        guard let room, let at = subviews.indices.first(where: { subviews[$0][AskCardYields.self] }) else { return natural }
        return Self.fitted(natural, yielding: at, room: room - gaps(subviews))
    }

    static func fitted(_ natural: [CGFloat], yielding at: Int, room: CGFloat) -> [CGFloat] {
        var heights = natural
        let over = natural.reduce(0, +) - room
        guard over > 0 else { return heights }
        // The whole card scrolls then: a part that scrolls by a line or so inside it
        // would take the swipe meant for the card.
        let short = natural[at] <= least * 2
        heights[at] = natural[at] - over >= least ? natural[at] - over : short ? natural[at] : least
        return heights
    }
}

private struct AskCardYields: LayoutValueKey {
    static let defaultValue = false
}

/// What a question is about, scrolling on its own where the card has only so much room,
/// with how much of it is still below.
struct AskCardSubject<Content: View>: View {
    @Environment(\.askRoom) private var room
    var spacing: CGFloat = 8
    /// Lines its parts fold away, which are more below too.
    var folded = 0
    @ViewBuilder let content: () -> Content
    @ScaledMetric(relativeTo: .footnote) private var line: CGFloat = 16
    @ScaledMetric(relativeTo: .caption) private var bar: CGFloat = AskLinesLeft.bar
    @State private var left = 0

    var body: some View {
        if room == nil {
            stack
        } else {
            ScrollViewReader { scroller in
                ScrollView {
                    stack
                        .onGeometryChange(for: Int.self) { [line, bar] geo in
                            AskLinesLeft.count(bottom: geo.frame(in: .scrollView).maxY,
                                               viewport: geo.bounds(of: .scrollView)?.height ?? 0, line: line,
                                               bar: bar)
                        } action: { left = $0 }
                        .id(0)
                }
                .scrollBounceBehavior(.basedOnSize)
                .overlay(alignment: .bottom) {
                    if left > 0 {
                        AskMoreLines(count: left + folded, bar: bar) {
                            withAnimation { scroller.scrollTo(0, anchor: .bottom) }
                        }
                    }
                }
            }
            .layoutValue(key: AskCardYields.self, value: true)
        }
    }

    private var stack: some View {
        VStack(alignment: .leading, spacing: spacing, content: content)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}
