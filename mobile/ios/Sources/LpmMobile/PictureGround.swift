import SwiftUI

/// The checkerboard that shows where a picture is see-through.
struct PictureGround: View {
    private static let square: CGFloat = 8

    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Color(.secondarySystemBackground)))
            var dark = Path()
            for row in 0...Int(size.height / Self.square) {
                for column in 0...Int(size.width / Self.square) where (row + column).isMultiple(of: 2) {
                    dark.addRect(CGRect(x: CGFloat(column) * Self.square, y: CGFloat(row) * Self.square,
                                        width: Self.square, height: Self.square))
                }
            }
            context.fill(dark, with: .color(Color(.systemFill)))
        }
        .accessibilityHidden(true)
    }
}
