import XCTest
@testable import LpmMobile

/// A copy's setup, merging it into its original, and a task for each new copy.
@MainActor
final class CopyWorkTests: XCTestCase {
    private func merge(_ more: [String: Any] = [:]) throws -> CopyMerge {
        try XCTUnwrap(CopyMerge(["into": "main", "commits": 2, "uncommitted": 0].merging(more) { $1 }))
    }

    func testTheMergeSaysWhatMovesAndWhatStays() throws {
        XCTAssertEqual(try merge().note, "2 commits")
        XCTAssertEqual(try merge(["commits": 0]).note, "Up to date")
        XCTAssertEqual(try merge(["commits": 1, "uncommitted": 3]).question(original: "shop", item: "copy"), """
        1 commit from this copy goes into main, the branch shop is on.

        3 files with changes that aren't committed stay in the copy only.
        """)
        XCTAssertEqual(try merge(["open": true]).question(original: "shop", item: "copy"),
                       "shop is in the middle of another merge. Finish or abort that one first.")
        XCTAssertNil(CopyMerge(nil))
    }

    func testStartWaitsOnlyWhileACopyIsBeingSetUp() {
        let setup: [String: Any] = ["command": "npm ci", "startedAt": 1]
        XCTAssertTrue(Project(["name": "a", "setup": setup]).startWaits)
        XCTAssertFalse(Project(["name": "a", "setup": setup, "running": true]).startWaits, "what runs can be stopped")
        XCTAssertFalse(Project(["name": "a"]).startWaits)
    }

    func testAMergeEndsOnceAndIsToldFromConflicts() {
        let store = CopyWorkStore()
        store.apply(.merge(project: "a", CopyMerge(["commits": 2, "uncommitted": 1])))
        store.apply(.merged(project: "a", error: nil, conflicts: false))
        XCTAssertEqual(store.outcomes["a"], .merged(stays: "1 file with changes that aren't committed stays in the copy only."))
        store.apply(.merged(project: "a", error: "CONFLICT", conflicts: true))
        XCTAssertEqual(store.outcomes["a"], .conflicts)
        store.apply(.merged(project: "a", error: "No", conflicts: false))
        XCTAssertEqual(store.outcomes["a"], .failed("No"))
    }

    func testNothingIsWaitedForOnceTheMacIsGone() {
        let store = CopyWorkStore()
        store.merge("a")
        store.stop("b")
        XCTAssertEqual([store.merging, store.stopping], [["a"], ["b"]])
        store.handleConnectionReset()
        XCTAssertEqual([store.merging, store.stopping], [[], []])
    }

    func testEachCopyIsSentItsOwnTask() throws {
        var options = DuplicateOptions()
        options.count = 2
        options.runMode = .command
        options.command = "claude"
        options.prompt = "Shared"
        options.prompts = ["", ""]
        options.setPromptEach(true)
        XCTAssertEqual(options.prompts, ["Shared", ""], "the shared task starts the first")
        options.prompts[1] = " Fix the login "
        func sent(_ options: DuplicateOptions) throws -> [String: Any] {
            let data = Data(Wire.duplicate(name: "web", options: options, reqId: "1").utf8)
            return try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        }
        XCTAssertEqual(try sent(options)["prompts"] as? [String], ["Shared", "Fix the login"])
        XCTAssertNil(try sent(options)["prompt"])
        let project = Project(["name": "web"])
        XCTAssertEqual(options.agentName(in: project), "Claude Code")
        options.command = "npm test"
        XCTAssertNil(try sent(options.sent(in: project))["prompts"], "nothing that starts would take them")
        options.setPromptEach(false)
        options.command = "claude"
        XCTAssertEqual(try sent(options)["prompt"] as? String, "Shared")
    }

    func testTheDemoMergesACopyOnce() {
        let server = DemoServer()
        server.demoAddProject(name: "storefront-2", copyOf: "storefront")
        let there = server.world.git["storefront"]?.ahead ?? 0
        server.world.git["storefront-2"]?.ahead = there + 2
        XCTAssertEqual(server.world.copyMerge("storefront-2")?["commits"] as? Int, 2)
        server.receive(Wire.copyWork("copyMergeInto", project: "storefront-2"))
        XCTAssertEqual(server.world.copyMerge("storefront-2")?["commits"] as? Int, 0)
        XCTAssertNil(server.world.copyMerge("storefront"))
    }
}
