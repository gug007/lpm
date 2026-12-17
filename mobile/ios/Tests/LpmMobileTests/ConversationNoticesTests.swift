import XCTest
@testable import LpmMobile

final class ConversationNoticesTests: XCTestCase {
    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }

    func testANoticeIsReadByItsKindOrItsWordsFromAnOlderMac() {
        let error = item(["id": "a", "kind": "notice", "text": "API Error: 529", "notice": "error"])
        let older = item(["id": "b", "kind": "notice", "text": "Interrupted"])
        let other = item(["id": "c", "kind": "notice", "text": "Something else"])
        XCTAssertEqual(error.kind, .notice("API Error: 529", .error))
        XCTAssertEqual(older.kind, .notice("Interrupted", .interrupted))
        XCTAssertEqual(other.kind, .notice("Something else", nil))
    }

    func testAStoppedTurnIsTimedFromItsPrompt() {
        let items = [
            item(["id": "p", "kind": "prompt", "text": "p", "at": 1_000.0]),
            item(["id": "n", "kind": "notice", "text": "Interrupted", "notice": "interrupted", "at": 65_000.0]),
            item(["id": "e", "kind": "notice", "text": "API Error", "notice": "error", "at": 70_000.0]),
        ]
        XCTAssertEqual(ConversationNotices.stoppedAfter(items), ["n": 64])
    }

    func testOnlyACodexTurnThatFailedLastHasDied() {
        let prompt = item(["id": "p", "kind": "prompt", "text": "p"])
        let error = item(["id": "e", "kind": "notice", "text": "Usage limit", "notice": "error"])
        XCTAssertTrue(ConversationNotices.died([prompt, error], provider: "codex"))
        XCTAssertFalse(ConversationNotices.died([prompt, error], provider: "claude"))
        XCTAssertFalse(ConversationNotices.died([prompt, error, prompt], provider: "codex"))
    }
}

final class ConversationRewindTests: XCTestCase {
    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }

    func testARewindCountsTheFilesChangedSinceAndTheLaterPromptsThatReadTheSame() {
        let edit: (String, String) -> ConversationItem = { id, path in
            self.item(["id": id, "kind": "tool", "what": "edit", "verb": "Edited", "subject": "a",
                       "path": path, "state": "done"])
        }
        let items = [
            item(["id": "p1", "kind": "prompt", "text": "Fix it\nplease"]),
            edit("e1", "/a.ts"),
            item(["id": "p2", "kind": "prompt", "text": "Fix it"]),
            edit("e2", "/a.ts"),
            edit("e3", "/b.ts"),
        ]
        XCTAssertEqual(ConversationRewind.plan(items, id: "p1"),
                       ConversationRewind.Plan(item: "p1", prompt: "Fix it\nplease", skip: 1, changed: 2,
                                               paths: ["/a.ts", "/b.ts"]))
        XCTAssertEqual(ConversationRewind.plan(items, id: "p2"),
                       ConversationRewind.Plan(item: "p2", prompt: "Fix it", skip: 0, changed: 2,
                                               paths: ["/a.ts", "/b.ts"]))
        XCTAssertNil(ConversationRewind.plan(items, id: "e1"))
        let ran = item(["id": "r1", "kind": "tool", "what": "run", "verb": "Ran", "subject": "touch tmp.txt",
                        "state": "done"])
        let plan = ConversationRewind.plan([item(["id": "p1", "kind": "prompt", "text": "Clean up"]), ran], id: "p1")
        XCTAssertEqual(plan?.ran, true)
        XCTAssertEqual(plan.map(ConversationRewindPrompt.message),
                       "Claude forgets everything after the prompt. Files stay as they are, including anything its commands changed since then.")
    }
}

final class ConversationEditPreviewTests: XCTestCase {
    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }

    func testTheLiveTurnPreviewsItsNewestEdit() {
        let edit: (String, String, String) -> ConversationItem = { id, path, state in
            self.item(["id": id, "kind": "tool", "what": "edit", "verb": "Edited", "subject": id,
                       "path": path, "state": state])
        }
        let items = [
            edit("old", "/old.ts", "done"),
            item(["id": "p", "kind": "prompt", "text": "Fix it"]),
            edit("a", "/a.ts", "done"),
            edit("b", "/b.ts", "done"),
            item(["id": "r", "kind": "tool", "what": "run", "verb": "Ran", "subject": "npm test", "state": "done"]),
            edit("c", "/c.ts", "failed"),
            item(["id": "t", "kind": "text", "text": "Done."]),
        ]
        XCTAssertEqual(ConversationEditPreview.previewed(items), "b")
        XCTAssertNil(ConversationEditPreview.previewed(Array(items.prefix(2))))
        XCTAssertNil(ConversationEditPreview.previewed([edit("x", "", "done")]))
    }
}
