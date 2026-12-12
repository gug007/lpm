import XCTest
@testable import LpmMobile

/// A to-do's images: the paths in its text, named "Image N" the way the
/// desktop's chips read, and listed for the sheet to show.
final class TodoTextTests: XCTestCase {
    private let shot = "/var/folders/T/TemporaryItems/Screenshot 2026-12-12 at 22.08.png"
    private let clip = "/var/folders/T/clipboard-h1.png"
    private var quotedShot: String { "\"\(shot)\"" }

    private func todo(_ text: String) -> TodoItem {
        TodoItem(["id": "a", "text": text, "status": "todo"])!
    }

    func testTheTitleNamesEachImageTheWayItsChipReads() {
        XCTAssertEqual(todo("Reopen closed tabs with ⌘⇧T \(quotedShot)\nmore").title,
                       "Reopen closed tabs with ⌘⇧T Image 1")
        XCTAssertEqual(todo("\(clip)  \(quotedShot) why?").title, "Image 1 Image 2 why?")
    }

    func testWordsRelativePathsAndOtherFilesStayAsWritten() {
        XCTAssertEqual(todo("Add retries to the webhook\n\nRetry 3 times.").title, "Add retries to the webhook")
        XCTAssertEqual(todo("Fix docs/logo.png and \"/tmp/notes.txt\" now").title,
                       "Fix docs/logo.png and \"/tmp/notes.txt\" now")
        XCTAssertEqual(todo("\"/tmp/a b.png\"x and /tmp/c.PNG,").images, [])
    }

    func testTheDetailNamesItsImagesOnFromTheTitles() {
        let t = todo("\(clip) What's off?\nCompare with \(quotedShot)\nand \(clip)")
        XCTAssertEqual(t.title, "Image 1 What's off?")
        XCTAssertEqual(t.detail, "Compare with Image 2\nand Image 3")
        XCTAssertEqual(t.images, [clip, shot, clip])
    }

    func testAQuotedPathReadsItsEscapes() {
        XCTAssertEqual(TodoText.images(#"see "/T/it\"s \\ a.jpeg" now"#), [#"/T/it"s \ a.jpeg"#])
        XCTAssertEqual(TodoText.images(#"C:\Users\me\shot.png and "C:\\Users\\me\\a b.webp""#),
                       [#"C:\Users\me\shot.png"#, #"C:\Users\me\a b.webp"#])
    }

    func testPartsKeepTheWordsAroundAnImage() {
        XCTAssertEqual(TodoText.parts("See \(clip) now"), [
            .init(text: "See ", image: nil, index: 0),
            .init(text: clip, image: clip, index: 1),
            .init(text: " now", image: nil, index: 0),
        ])
    }
}
