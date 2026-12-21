import XCTest
@testable import LpmMobile

/// Pinned note chats: what the phone reads and sends, and the order it keeps
/// its list in between fetches.
final class NoteChatPinTests: XCTestCase {
    private func chat(_ id: String, updatedAt: Int, pinned: Bool? = nil) -> NoteChat {
        var o: [String: Any] = ["id": id, "title": id, "createdAt": 1, "updatedAt": updatedAt]
        if let pinned { o["pinned"] = pinned }
        return NoteChat(o)
    }

    func testAnOlderMacsChatReadsAsUnpinned() {
        XCTAssertFalse(chat("a", updatedAt: 5).pinned)
        XCTAssertTrue(chat("a", updatedAt: 5, pinned: true).pinned)
    }

    func testPinnedChatsLeadThenTheMostRecentlyUpdated() {
        let list = [chat("old", updatedAt: 1), chat("new", updatedAt: 9),
                    chat("pinned-old", updatedAt: 2, pinned: true),
                    chat("pinned-new", updatedAt: 4, pinned: true)]
        XCTAssertEqual(NoteChat.ordered(list).map(\.id), ["pinned-new", "pinned-old", "new", "old"])
    }

    func testChatsUpdatedTogetherKeepTheMacsIdOrder() {
        let list = [chat("b", updatedAt: 3), chat("a", updatedAt: 3)]
        XCTAssertEqual(NoteChat.ordered(list).map(\.id), ["a", "b"])
    }

    func testPinningKeepsEverythingElseAboutTheChat() {
        let pinned = chat("a", updatedAt: 7).with(pinned: true)
        XCTAssertTrue(pinned.pinned)
        XCTAssertEqual(pinned.updatedAt, 7)
        XCTAssertEqual(pinned.title, "a")
        XCTAssertEqual(pinned.with(updatedAt: 9).pinned, true)
    }

    func testThePinRequestNamesTheChatAndTheState() throws {
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.notesPinChat(project: "web", chatId: "c-1", pinned: true).utf8)) as? [String: Any])
        XCTAssertEqual(sent["t"] as? String, "notesPinChat")
        XCTAssertEqual(sent["project"] as? String, "web")
        XCTAssertEqual(sent["chatId"] as? String, "c-1")
        XCTAssertEqual(sent["pinned"] as? Bool, true)
    }

    func testThePinReplyCarriesTheStateTheMacSet() {
        let reply = Wire.Inbound.parse(#"{"t":"notesPinChat","project":"web","chatId":"c-1","pinned":true,"ok":true}"#)
        guard case .notesPinChat(let project, let chatId, let pinned, let error) = reply else {
            return XCTFail("not a pin reply")
        }
        XCTAssertEqual(project, "web")
        XCTAssertEqual(chatId, "c-1")
        XCTAssertTrue(pinned)
        XCTAssertNil(error)
    }

    func testARefusedPinSaysWhy() {
        let reply = Wire.Inbound.parse(#"{"t":"notesPinChat","project":"web","chatId":"c-1","ok":false,"error":"notes: chat not found"}"#)
        guard case .notesPinChat(_, _, _, let error) = reply else { return XCTFail("not a pin reply") }
        XCTAssertEqual(error, "notes: chat not found")
    }
}
