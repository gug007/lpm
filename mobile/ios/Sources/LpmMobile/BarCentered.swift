import SwiftUI

extension View {
    /// Keeps a toolbar title on `axis`, the bar's middle in global coordinates.
    /// The bar gives the title the room between its buttons, which leans away from
    /// the side with more of them; the title takes the widest span centered on
    /// `axis` that fits in that room, and moves over onto it.
    func centeredOnBar(_ axis: CGFloat?) -> some View {
        modifier(BarCentered(axis: axis))
    }
}

extension EnvironmentValues {
    /// The width a title centered on the bar has.
    @Entry var barTitleWidth: CGFloat?
}

private struct BarCentered: ViewModifier {
    let axis: CGFloat?
    @State private var room: CGRect = .zero

    func body(content: Content) -> some View {
        let middle = room.width > 0 ? axis : nil
        let half = middle.map { max(0, min($0 - room.minX, room.maxX - $0)) }
        let width = half.map { $0 * 2 }
        content
            .environment(\.barTitleWidth, width)
            .frame(width: width)
            .offset(x: middle.map { $0 - room.midX } ?? 0)
            // The bar sizes the title to what it asks for, so ask for more than any
            // bar has: it then gets all the room between the buttons to work in.
            .frame(idealWidth: 10_000, maxWidth: .infinity)
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { room = $0 }
    }
}
