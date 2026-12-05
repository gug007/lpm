import XCTest
@testable import LpmMobile

@MainActor
final class ChatSearchTests: XCTestCase {
    private let frame = #"{"t":"chatSearch","project":"app","query":"retry","ok":true,"searched":12,"more":true,"chats":[{"session":{"key":"claude:a","provider":"claude","sessionId":"a","title":"Fix the queue","preview":"","updatedAt":5,"openIn":"lpm-2"},"found":[{"saidBy":"prompt","before":"please ","found":"retry","after":" it"},{"saidBy":"reply","before":"","found":"Retry","after":" works"}]}]}"#

    func testAFoundConversationIsReadAsItsRowAndItsPlaces() {
        guard case let .chatSearch(page) = Wire.Inbound.parse(frame) else { return XCTFail("not read as a chat search") }
        XCTAssertEqual(page.query, "retry")
        XCTAssertEqual(page.searched, 12)
        XCTAssertTrue(page.more)
        let chat = page.chats?.first
        XCTAssertEqual(chat?.id, "claude:a")
        XCTAssertEqual(chat?.session.openIn, "lpm-2")
        XCTAssertEqual(chat?.found.map(\.saidBy), ["prompt", "reply"])
        XCTAssertEqual(chat?.found.first.map { $0.before + $0.found + $0.after }, "please retry it")
    }

    func testOnlyTheAnswerToTheWordsOnScreenIsKept() {
        let store = AgentLaunchStore()
        store.searchChats("app", query: "retry")
        XCTAssertEqual(store.chatSearches["app"]?.loading, true)
        store.applyChatSearch(ChatSearchPage(["t": "chatSearch", "project": "app", "query": "ret", "ok": true, "chats": []]))
        XCTAssertEqual(store.chatSearches["app"]?.loading, true)
        guard case let .chatSearch(page) = Wire.Inbound.parse(frame) else { return XCTFail("not read as a chat search") }
        store.applyChatSearch(page)
        XCTAssertEqual(store.chatSearches["app"]?.loading, false)
        XCTAssertEqual(store.chatSearches["app"]?.chats.count, 1)

        store.searchChats("app", query: "retry it")
        XCTAssertEqual(store.chatSearches["app"]?.chats.count, 1, "kept up while the new words are looked for")
        store.applyChatSearch(ChatSearchPage(["t": "chatSearch", "project": "app", "query": "retry it", "ok": false, "error": "No."]))
        XCTAssertEqual(store.chatSearches["app"]?.error, "No.")
        XCTAssertEqual(store.chatSearches["app"]?.chats.count, 0)

        store.searchChats("app", query: "r")
        XCTAssertNil(store.chatSearches["app"])
    }
}
