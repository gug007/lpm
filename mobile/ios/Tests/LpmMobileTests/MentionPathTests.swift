import XCTest
@testable import LpmMobile

final class MentionPathTests: XCTestCase {
    func testAPathWithoutSpacesGoesInAsItIs() {
        XCTAssertEqual(mentionPath("app/page.tsx", agent: "claude"), "app/page.tsx")
        XCTAssertEqual(mentionPath("app/(shop)/page.tsx", agent: "gemini"), "app/(shop)/page.tsx")
    }

    func testAPathWithASpaceGoesInQuotes() {
        XCTAssertEqual(mentionPath("docs/Brand guide.md", agent: "claude"), "\"docs/Brand guide.md\"")
        XCTAssertEqual(mentionPath("docs/Brand guide.md", agent: ""), "\"docs/Brand guide.md\"")
        XCTAssertEqual(mentionPath("a \"b\".md", agent: "claude"), "a \"b\".md")
    }

    func testGeminiGetsEachSpecialCharacterEscapedButNotOnWindows() {
        XCTAssertEqual(mentionPath("docs/Brand guide (v2).md", agent: "gemini"), #"docs/Brand\ guide\ \(v2\).md"#)
        XCTAssertEqual(mentionPath("docs/Brand guide.md", agent: "gemini", windows: true), "\"docs/Brand guide.md\"")
    }
}
