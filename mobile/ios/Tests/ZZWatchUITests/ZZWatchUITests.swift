import XCTest

// Throwaway: drives lpm Link on a Watch simulator paired with an iPhone
// simulator that holds three answerable notifications. Deleted after the check.
final class ZZWatchUITests: XCTestCase {
    private let shots = "/private/tmp/claude-501/s/160695102306/scratchpad/watch-shots"
    private let app = XCUIApplication()

    private func shot(_ name: String) {
        let data = XCUIScreen.main.screenshot().pngRepresentation
        try? data.write(to: URL(fileURLWithPath: "\(shots)/\(name).png"))
    }

    private func dump(_ name: String) {
        try? app.debugDescription.write(toFile: "\(shots)/\(name).txt", atomically: true, encoding: .utf8)
    }

    func testListPressReplyAndTalk() throws {
        app.launch()
        let permission = app.buttons.matching(NSPredicate(format: "label CONTAINS 'proceed'")).firstMatch
        XCTAssertTrue(permission.waitForExistence(timeout: 30))
        sleep(1)
        shot("1-list")
        dump("1-list")
        app.swipeUp()
        shot("1b-list-scrolled")
        app.swipeDown()

        permission.tap()
        let allow = app.buttons["Allow"]
        XCTAssertTrue(allow.waitForExistence(timeout: 10))
        shot("2-permission")
        dump("2-permission")
        allow.tap()
        let failed = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Mac'")).firstMatch
        XCTAssertTrue(failed.waitForExistence(timeout: 40))
        shot("3-permission-not-sent")
        dump("3-permission-not-sent")
        app.navigationBars.buttons.firstMatch.tap()

        let reply = app.buttons.matching(NSPredicate(format: "label CONTAINS 'retry'")).firstMatch
        if reply.waitForExistence(timeout: 10) {
            reply.tap()
            let write = app.buttons["Reply"]
            XCTAssertTrue(write.waitForExistence(timeout: 10))
            write.tap()
            let suggestion = app.buttons["Run the tests"]
            XCTAssertTrue(suggestion.waitForExistence(timeout: 10))
            shot("4-reply-suggestions")
            dump("4-reply-suggestions")
            suggestion.tap()
            XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Mac'")).firstMatch
                .waitForExistence(timeout: 40))
            shot("5-reply-not-sent")
        }
    }

    func testTalk() throws {
        app.launch()
        let talk = app.buttons["Talk"]
        XCTAssertTrue(talk.waitForExistence(timeout: 30))
        talk.tap()
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        shot("6-talk")
        dump("6-talk")
        field.tap()
        sleep(2)
        shot("7-talk-input")
        dump("7-talk-input")
        app.typeText("Restart the web service\n")
        sleep(5)
        shot("8-talk-after")
        dump("8-talk-after")
    }
}
