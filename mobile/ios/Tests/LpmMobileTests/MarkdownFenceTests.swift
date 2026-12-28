import XCTest
@testable import LpmMobile

final class MarkdownFenceTests: XCTestCase {
    private let readme = "# Shop\n\n```sh\nnpm ci\n```\n\nOpen port 5199."

    private func texts(_ source: String) -> [String] { MarkdownBlock.parse(source).map(\.text) }

    func testALongerFenceHoldsFencesOfItsOwn() {
        let blocks = MarkdownBlock.parse("Here it is:\n````md\n\(readme)\n````\nSave it.")
        XCTAssertEqual(blocks.map(\.text), ["Here it is:", readme, "Save it."])
        guard case .code(_, let language, _) = blocks[1].kind else { return XCTFail("no code: \(blocks[1].kind)") }
        XCTAssertEqual(language, "md")
        XCTAssertEqual(texts("~~~py\n\"\"\"\n```\n\"\"\"\n~~~"), ["\"\"\"\n```\n\"\"\""])
    }

    func testAFenceInAListLosesTheListsSpaces() {
        XCTAssertEqual(texts("1. Create it:\n\n   ```python\n   def a():\n       return 1\n\n   print(a())\n   ```\n2. Run it."),
                       ["Create it:", "def a():\n    return 1\n\nprint(a())", "Run it."])
        XCTAssertEqual(texts("  ```\n one\n    two\nthree\n  ```"), ["one\n  two\nthree"])
    }

    func testCodeInBackticksThatOpensALineIsNoFence() {
        XCTAssertEqual(texts("```npm ci``` installs it.\n\nThen run."), ["```npm ci``` installs it.", "Then run."])
    }

    func testAReplysPreviewSkipsACodeBlockHoldingFences() {
        XCTAssertEqual(AgentReply.closingParagraph("Here it is:\n\n````md\n\(readme)\n````"), "Here it is:")
    }
}
