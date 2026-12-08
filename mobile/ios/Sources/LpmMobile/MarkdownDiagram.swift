import SwiftUI

/// What a diagram's code draws; with no `picture` it's no diagram, only code.
final class DiagramDrawing: Sendable {
    let picture: UIImage?

    init(_ picture: UIImage? = nil) { self.picture = picture }
}

/// Draws the diagrams agents write as code.
@MainActor
protocol DiagramDrawer: AnyObject {
    /// What `code` draws, if it has been drawn.
    func drawn(_ code: String, dark: Bool) -> DiagramDrawing?
    func draw(_ code: String, dark: Bool) async -> DiagramDrawing
}

extension EnvironmentValues {
    /// With none, as in a notification, a diagram is shown as its code.
    @Entry var diagrams: (any DiagramDrawer)? = nil
}

/// A diagram in its code block, or the room it's taken to need until it's drawn. It
/// shrinks to fit, but no smaller than its words can be read at: one still too wide
/// scrolls sideways.
struct MarkdownDiagram: View {
    static func isDiagram(_ language: String) -> Bool {
        ["mermaid", "mmd"].contains(language.lowercased())
    }

    /// How long a diagram is on screen before it's drawn, so one scrolled past isn't.
    static let settle: Duration = .milliseconds(120)
    private static let smallest: CGFloat = 0.75

    let picture: UIImage?
    let lineCount: Int

    var body: some View {
        if let picture {
            let width = picture.size.width
            ViewThatFits(in: .horizontal) {
                image(picture)
                    .frame(minWidth: width * Self.smallest, idealWidth: width * Self.smallest, maxWidth: width)
                    .frame(maxWidth: .infinity)
                ScrollView(.horizontal, showsIndicators: false) {
                    image(picture).frame(width: width * Self.smallest)
                }
            }
            .padding(10)
        } else {
            Color.clear.frame(height: min(max(CGFloat(lineCount) * 32, 120), 300))
        }
    }

    private func image(_ picture: UIImage) -> some View {
        Image(uiImage: picture)
            .resizable()
            .aspectRatio(picture.size, contentMode: .fit)
            .accessibilityLabel("Diagram")
    }
}
