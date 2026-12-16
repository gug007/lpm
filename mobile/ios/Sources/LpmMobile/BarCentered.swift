import SwiftUI

extension View {
    /// Keeps a toolbar title on `axis`, the bar's middle in global coordinates.
    /// The bar gives the title the room between its buttons, which leans away from
    /// the side with more of them; the title takes the widest span centered on
    /// `axis` that fits in that room, and moves over onto it. With `movesOver` it
    /// keeps its own width instead, and leaves `axis` as far as that takes.
    func centeredOnBar(_ axis: CGFloat?, movesOver: Bool = false) -> some View {
        modifier(BarCentered(axis: axis, movesOver: movesOver))
    }
}

private struct BarCentered: ViewModifier {
    let axis: CGFloat?
    let movesOver: Bool
    @State private var room: CGRect = .zero
    @State private var width: CGFloat = 0

    private var middle: CGFloat? {
        guard let axis, room.width > 0 else { return nil }
        guard movesOver else { return axis }
        return max(room.minX + width / 2, min(axis, room.maxX - width / 2))
    }

    func body(content: Content) -> some View {
        let middle = middle
        let half = movesOver ? nil : middle.map { max(0, min($0 - room.minX, room.maxX - $0)) }
        content
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .frame(width: half.map { $0 * 2 })
            .offset(x: middle.map { $0 - room.midX } ?? 0)
            // The bar sizes the title to what it asks for, so ask for more than any
            // bar has: it then gets all the room between the buttons to work in.
            .frame(idealWidth: 10_000, maxWidth: .infinity)
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { room = $0 }
    }
}
