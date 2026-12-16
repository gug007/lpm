import SwiftUI

/// A row that scrolls sideways, its edge fading on a side that has more of it.
struct FadingRow<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @State private var more = More()

    private struct More: Equatable {
        var before = false
        var after = false
    }

    private static var fade: CGFloat { 28 }
    /// The space before the first and after the last item, which isn't more of the row.
    private static var inset: CGFloat { 12 }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            content()
                .padding(.horizontal, Self.inset)
                .onGeometryChange(for: More.self) { row in
                    let shown = row.bounds(of: .scrollView(axis: .horizontal)) ?? .infinite
                    return More(before: shown.minX > Self.inset,
                                after: shown.maxX < row.size.width - Self.inset)
                } action: { more = $0 }
        }
        .mask {
            HStack(spacing: 0) {
                edge(more.before, from: .leading, to: .trailing)
                Rectangle()
                edge(more.after, from: .trailing, to: .leading)
            }
        }
    }

    private func edge(_ fades: Bool, from: UnitPoint, to: UnitPoint) -> some View {
        LinearGradient(colors: [.black.opacity(fades ? 0 : 1), .black], startPoint: from, endPoint: to)
            .frame(width: Self.fade)
    }
}
