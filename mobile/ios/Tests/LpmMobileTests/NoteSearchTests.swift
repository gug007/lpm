import XCTest
@testable import LpmMobile

/// Finding a note: by every word, by an attached file's name and in the other
/// projects, a copy's shared notebook, and a chat named after its first note.
@MainActor
final class NoteSearchTests: XCTestCase {
    func testTheRequestAndItsReply() throws {
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.notesSearchOthers(project: "web", query: "stripe", limit: 20).utf8)) as? [String: Any])
        XCTAssertEqual(sent["t"] as? String, "notesSearchOthers")
        XCTAssertEqual(sent["project"] as? String, "web")
        XCTAssertEqual(sent["limit"] as? Int, 20)

        let hit = NoteSearchHit(["id": "m", "chatId": "c", "chatTitle": "General", "ts": 5, "snippet": "",
                                 "files": [["name": "invoice.pdf", "size": 2048]], "project": "api"])
        XCTAssertEqual(hit.files, [NoteSearchHit.NoteFile(name: "invoice.pdf", size: 2048)])
        XCTAssertEqual(hit.project, "api")
        let older = NoteSearchHit(["id": "m", "chatId": "c", "snippet": "hello"])
        XCTAssertEqual(older.files, [])
        XCTAssertEqual(older.project, "")
    }

    func testTheDemoFindsEveryWordAndAttachedFiles() async throws {
        let server = DemoServer()
        let search = { (project: String, query: String) async throws -> [[String: Any]] in
            try await self.reply(of: server, to: ["t": "notesSearch", "project": project, "query": query, "limit": 50])
        }
        let both = try await search("storefront", "SPINNER slow")
        XCTAssertEqual(both.count, 1)
        let mixed = try await search("storefront", "spinner nowhere-to-be-found")
        XCTAssertTrue(mixed.isEmpty)
        let file = try await search("storefront", "summary-card.png")
        XCTAssertEqual((file.first?["files"] as? [[String: Any]])?.first?["name"] as? String, "summary-card.png")
        let elsewhere = try await reply(of: server, to: ["t": "notesSearchOthers", "project": "storefront",
                                                         "query": "bug", "limit": 50])
        XCTAssertEqual(elsewhere.map { $0["project"] as? String }, ["api-gateway"])
    }

    private func reply(of server: DemoServer, to frame: [String: Any]) async throws -> [[String: Any]] {
        let got = expectation(description: "a reply")
        var hits: [[String: Any]] = []
        server.deliver = { text in
            guard let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                  o["t"] as? String == frame["t"] as? String else { return }
            hits = o["hits"] as? [[String: Any]] ?? []
            got.fulfill()
        }
        server.receive(Wire.json(frame))
        await fulfillment(of: [got], timeout: 3)
        return hits
    }

    func testAChatWithoutANameTakesItsFirstNotesWords() async throws {
        let model = AppModel()
        model.enterDemo()
        model.notes.loadChats("storefront")
        await until { !model.notes.chatList("storefront").isEmpty }
        model.notes.createChat("storefront", title: "  ")
        await until { model.notes.chatList("storefront").contains { $0.title == NotesStore.newChatTitle } }
        let chat = try XCTUnwrap(model.notes.chatList("storefront").first { $0.title == NotesStore.newChatTitle })
        model.notes.addNote("storefront", chatId: chat.id, text: "Ask the bank about the refund limits before Monday", attachments: [])
        await until { model.notes.title("storefront", chatId: chat.id) != NotesStore.newChatTitle }
        XCTAssertEqual(model.notes.title("storefront", chatId: chat.id), "Ask the bank about the refund…")
    }
}
