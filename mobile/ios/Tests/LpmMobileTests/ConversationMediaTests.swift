import XCTest
@testable import LpmMobile

/// The files an answer names, as the Android app's ConversationMediaTest has them.
@MainActor
final class ConversationMediaTests: XCTestCase {
    private func media(_ path: String, _ extra: [String: Any] = [:]) -> [String: Any] {
        ["path": path, "kind": "image"].merging(extra) { $1 }
    }

    private func text(_ id: String, _ media: [String: Any]...) -> ConversationItem {
        ConversationItem(["id": id, "kind": "text", "text": id, "media": media])!
    }

    func testAFileNamedTwiceShowsAsItWasLastWritten() {
        let named = ConversationMedia.placed([
            text("a", media("/p/a.png", ["version": 1]), media("/p/b.png", ["version": 9])),
            text("b", media("/p/a.png", ["version": 2, "height": 20])),
            text("c", media("/p/a.png", ["version": 2])),
        ]).named
        XCTAssertEqual(named.map(\.path), ["/p/a.png", "/p/b.png"])
        XCTAssertEqual(named.map(\.version), [2, 9])
        XCTAssertEqual(named.first?.height, 20)
    }

    func testAFileWrittenAgainIsAnotherPicture() {
        let key = ConversationMediaStore.key
        XCTAssertEqual(key("web", "/p/a.png", 1), key("web", "/p/a.png", 1))
        XCTAssertNotEqual(key("web", "/p/a.png", 1), key("web", "/p/a.png", 2))
        XCTAssertNil(ConversationMedia(media("/p/a.png"))?.version, "a Mac that doesn't say")
    }

    func testASoundComesWithItsLengthAndSaysWhenItsGone() {
        let sound: [String: Any] = ["kind": "audio", "made": true]
        let there = ConversationMedia(media("/m/welcome.mp3", sound.merging(["duration": 4.5]) { $1 }))
        XCTAssertEqual(there?.kind, .audio)
        XCTAssertEqual(there?.duration, 4.5)
        XCTAssertEqual(there?.gone, false)
        let gone = media("/m/welcome.mp3", sound.merging(["gone": true]) { $1 })
        XCTAssertEqual(ConversationMedia.placed([text("a", gone)]).made.map(\.gone), [true])
    }

    func testIsNamedByItsPathsLastPartOnWindowsToo() {
        let name = { ConversationMedia(self.media($0))?.name }
        XCTAssertEqual(name("/Users/me/shot.png"), "shot.png")
        XCTAssertEqual(name(#"C:\Users\me\shot.png"#), "shot.png")
        XCTAssertEqual(name(#"C:\Users/me/shot.png"#), "shot.png")
        XCTAssertEqual(name(#"\\server\share\shot.png"#), "shot.png")
        XCTAssertEqual(name(#"/Users/me/a\b.png"#), #"a\b.png"#)
    }
}
