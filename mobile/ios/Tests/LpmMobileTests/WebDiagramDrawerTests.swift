import XCTest
@testable import LpmMobile

@MainActor
final class WebDiagramDrawerTests: XCTestCase {
    func testKnowsADiagramByItsLanguage() {
        XCTAssertTrue(MarkdownDiagram.isDiagram("mermaid"))
        XCTAssertTrue(MarkdownDiagram.isDiagram("Mermaid"))
        XCTAssertTrue(MarkdownDiagram.isDiagram("mmd"))
        XCTAssertFalse(MarkdownDiagram.isDiagram("swift"))
        XCTAssertFalse(MarkdownDiagram.isDiagram(""))
    }

    func testDrawsADiagramAndKeepsIt() async throws {
        let code = "flowchart TD\n  A[One] --> B[Two]"
        XCTAssertNil(WebDiagramDrawer.shared.drawn(code, dark: false))
        let drawing = await WebDiagramDrawer.shared.draw(code, dark: false)
        let image = try XCTUnwrap(drawing.picture)
        XCTAssertEqual(image.scale, UIScreen.main.scale, accuracy: 0.1)
        XCTAssertGreaterThan(image.size.width, 50)
        XCTAssertGreaterThan(image.size.height, image.size.width * 0.5)
        XCTAssertIdentical(drawing, WebDiagramDrawer.shared.drawn(code, dark: false))
        XCTAssertNil(WebDiagramDrawer.shared.drawn(code, dark: true))
    }

    func testLeavesWhatIsNoDiagramAsCode() async {
        let drawing = await WebDiagramDrawer.shared.draw("flowchart TD\n  A[broken --> ???", dark: true)
        XCTAssertNil(drawing.picture)
    }
}
