import XCTest
@testable import LpmMobile

@MainActor
final class NoteDraftTests: XCTestCase {
    private let mac = UUID().uuidString, other = UUID().uuidString
    private let drafts = NoteDraftStore()

    func testEachChatOfEachMacKeepsItsOwnDraft() {
        drafts.draft(mac, "web", chatId: "a").text = "hello"
        XCTAssertEqual(drafts.draft(mac, "web", chatId: "a").text, "hello")
        for (at, project, chat) in [(mac, "web", "b"), (mac, "api", "a"), (other, "web", "a")] {
            XCTAssertEqual(drafts.draft(at, project, chatId: chat).text, "")
            XCTAssertFalse(drafts.has(at, project, chatId: chat))
        }
        XCTAssertTrue(drafts.has(mac, "web", chatId: "a"))
        drafts.draft(mac, "web", chatId: "a").text = " \n"
        XCTAssertFalse(drafts.has(mac, "web", chatId: "a"), "nothing to come back to")
    }

    func testAFileStillLoadingLandsInTheChatItWasPickedIn() {
        let draft = drafts.draft(mac, "web", chatId: "a")
        let file = draft.reserve(name: "photo.jpg", mimeType: "image/jpeg")
        _ = drafts.draft(mac, "web", chatId: "b")
        draft.fill(file, data: Data([1]), thumbnail: nil)
        XCTAssertEqual(drafts.draft(mac, "web", chatId: "a").files.first?.data, Data([1]))
        XCTAssertTrue(drafts.draft(mac, "web", chatId: "b").isEmpty)
        XCTAssertTrue(drafts.has(mac, "web", chatId: "a"))
    }

    func testAFileOverTheLimitIsTurnedAwayWithAReason() {
        let draft = NoteDraft()
        let file = draft.reserve(name: "big.zip", mimeType: "application/zip")
        draft.fill(file, data: Data(count: NoteAttachmentStore.byteLimit + 1), thumbnail: nil)
        XCTAssertTrue(draft.isEmpty)
        XCTAssertNotNil(draft.toast)
    }

    func testTheMacTakingANoteLetsGoOfThatAloneAndNotOfWhatCameAfter() {
        let draft = NoteDraft()
        draft.text = "first"
        for name in ["1", "2"] {
            draft.fill(draft.reserve(name: name, mimeType: "text/plain"), data: Data([1]), thumbnail: nil)
        }
        XCTAssertEqual(draft.beginSending().map(\.name), ["1", "2"])
        draft.text = "first and more"
        _ = draft.reserve(name: "3", mimeType: "text/plain")
        draft.accepted(text: true, files: 1)
        XCTAssertEqual(draft.text, "and more")
        XCTAssertEqual(draft.files.map(\.name), ["2", "3"])
        draft.accepted(text: false, files: 1)
        XCTAssertEqual(draft.text, "and more")
        XCTAssertEqual(draft.files.map(\.name), ["3"])
    }

    func testDeletingAChatOrRemovingAMacDropsWhatWasWrittenThere() {
        for (at, chat) in [(mac, "a"), (mac, "b"), (other, "a")] {
            drafts.draft(at, "web", chatId: chat).text = "secret"
        }
        drafts.drop(mac, "web", chatId: "a")
        XCTAssertFalse(drafts.has(mac, "web", chatId: "a"))
        XCTAssertEqual(drafts.draft(mac, "web", chatId: "a").text, "")
        XCTAssertTrue(drafts.has(mac, "web", chatId: "b"))
        drafts.forget(mac)
        XCTAssertFalse(drafts.has(mac, "web", chatId: "b"))
        XCTAssertTrue(drafts.has(other, "web", chatId: "a"))
    }

    func testAMachineOpenedThroughAMacKeepsItsDraftsBetweenVisitsAndGoesWithThatMac() {
        let macId = UUID()
        func visit() -> MacRecord {
            MacRecord(localId: UUID(), serverId: nil, name: "box", hosts: [], port: 8765,
                      via: MacVia(macId: macId, slug: "box"))
        }
        drafts.draft(visit().draftsId, "web", chatId: "a").text = "hello"
        XCTAssertEqual(drafts.draft(visit().draftsId, "web", chatId: "a").text, "hello")
        drafts.forget(macId.uuidString)
        XCTAssertFalse(drafts.has(visit().draftsId, "web", chatId: "a"))
    }

    func testAnAcceptedNoteClearsItsChatsDraftWithTheChatClosed() {
        let store = NotesStore()
        let draft = store.draft("web", chatId: "sent"), kept = store.draft("web", chatId: "kept")
        draft.text = "on its way"
        kept.text = "not yet"
        defer { kept.text = "" }
        store.addNote("web", chatId: "sent", text: draft.text, attachments: draft.beginSending())
        XCTAssertTrue(store.hasDraft("web", chatId: "sent"), "held until the Mac has it")
        store.finishAddNote("web", chatId: "sent",
                            message: NoteMessage(["id": "1", "chatId": "sent", "ts": 1, "text": "on its way"]), error: nil)
        XCTAssertFalse(store.hasDraft("web", chatId: "sent"))
        XCTAssertTrue(store.hasDraft("web", chatId: "kept"))
    }
}
