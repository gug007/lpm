import XCTest
@testable import LpmMobile

/// What leaving a skill or an MCP server with changes in it asks, in the desktop's words.
final class UnsavedEditTests: XCTestCase {
    private let lists = LpmCommandLists([
        "global": ["scope": "global", "folders": [], "commands": []],
        "project": ["scope": "project", "folders": ["Bugs"], "commands": [
            ["scope": "project", "folder": "Bugs", "name": "fix-ticket", "description": "", "body": "Fix it"],
            ["scope": "project", "folder": NSNull(), "name": "ship", "description": "", "body": "Ship it"],
        ]],
    ])

    private func draft(_ name: String, _ body: String = "Do it", original: LpmCommandRef? = nil) -> LpmCommandDraft {
        LpmCommandDraft(original: original, scope: .project, folder: nil, name: name, description: "", body: body)
    }

    func testItAsksToSaveByName() {
        let edit = UnsavedEdit(name: "/fix-ticket", noun: "skill", blocked: nil)
        XCTAssertEqual(edit.title, "Save your changes to /fix-ticket?")
        XCTAssertEqual(edit.message, "If you don't, they're lost.")
        let new = UnsavedEdit(name: nil, noun: "server", blocked: nil)
        XCTAssertEqual(new.title, "Save the new server?")
        XCTAssertEqual(new.message, "If you don't, it's lost.")
    }

    func testOneThatCantBeSavedYetSaysWhy() {
        let edit = UnsavedEdit(name: "/fix-ticket", noun: "skill", blocked: "Write the prompt.")
        XCTAssertEqual(edit.title, "Discard your changes to /fix-ticket?")
        XCTAssertEqual(edit.message, "They can't be saved yet. Write the prompt.")
        let new = UnsavedEdit(name: nil, noun: "skill", blocked: "Give it a name.")
        XCTAssertEqual(new.title, "Discard the new skill?")
        XCTAssertEqual(new.message, "It can't be saved yet. Give it a name.")
    }

    func testAReasonWithoutAFullStopGetsOne() {
        let edit = UnsavedEdit(name: "Run Tests", noun: "action", blocked: "Say what Lint runs, or remove it")
        XCTAssertEqual(edit.message, "They can't be saved yet. Say what Lint runs, or remove it.")
    }

    func testASkillSaysWhatStopsItFromBeingSaved() {
        XCTAssertEqual(draft("").problem(in: lists), "Give it a name.")
        XCTAssertEqual(draft("Fix").problem(in: lists), "Lowercase letters, numbers and single hyphens.")
        XCTAssertEqual(draft("tidy", " \n").problem(in: lists), "Write the prompt.")
        XCTAssertEqual(draft("fix-ticket").problem(in: lists), "/fix-ticket already exists in the Bugs folder.")
        XCTAssertEqual(draft("ship").problem(in: lists), "/ship already exists in No folder.")
        XCTAssertNil(draft("tidy").problem(in: lists))
        XCTAssertNil(draft("ship").problem(in: nil))
        let itself = LpmCommandRef(scope: .project, folder: nil, name: "ship")
        XCTAssertNil(draft("ship", original: itself).problem(in: lists))
    }
}

/// Skills that couldn't be read say so in one plain sentence, never the Mac's raw error.
@MainActor
final class SkillsReadFailureTests: XCTestCase {
    func testTheReasonIsOnePlainSentence() {
        XCTAssertEqual(SkillsUnread.reason(MacRequestError.mac("read /Users/me/.lpm: Permission denied (os error 13)")),
                       "lpm isn't allowed to open the folder they're in.")
        XCTAssertEqual(SkillsUnread.reason(MacRequestError.mac("invalid utf-8 at 12")),
                       "Something went wrong while opening their files.")
        XCTAssertEqual(SkillsUnread.reason(MacRequestError.timedOut), "The Mac didn't answer in time.")
        XCTAssertEqual(SkillsUnread.reason(MacRequestError.disconnected), "Lost the connection to the Mac.")
    }

    func testTryingAgainShowsItsReadingUntilItFailsAgain() async {
        let store = LpmCommandsStore()
        func failed() async -> Bool {
            for _ in 0..<100 where store.loadError["storefront"] == nil { try? await Task.sleep(for: .milliseconds(10)) }
            return store.loadError["storefront"] == "Lost the connection to the Mac."
        }
        store.load("storefront")
        let first = await failed()
        XCTAssertTrue(first)
        store.load("storefront")
        XCTAssertNil(store.loadError["storefront"])
        let second = await failed()
        XCTAssertTrue(second)
        XCTAssertNil(store.lists["storefront"])
    }
}
