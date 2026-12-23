import XCTest
@testable import LpmMobile

/// Committing only some of a file's changes: reading them, the ticks, what a commit
/// carries, and the demo Mac leaving the rest uncommitted.
@MainActor
final class CommitChangesTests: XCTestCase {
    private let diff = """
    diff --git a/billing.ts b/billing.ts
    --- a/billing.ts
    +++ b/billing.ts
    @@ -13,9 +13,10 @@ export function total() {
     a
     b
    -old total
    +new total
    +rounded
     c
     d
    -old tax
    +new tax
     e
     f
     g
    @@ -40,2 +41,1 @@
     y
    -gone
    \\ No newline at end of file
    """

    private func file(_ diff: String, stamp: String = "1", parts: Int? = nil) -> CommitFileChanges? {
        CommitFileChanges(["stamp": stamp, "diff": diff, "modeChanged": false,
                           "parts": parts ?? CommitFileChanges.changes(in: diff).count])
    }

    private func git(_ paths: String...) -> [GitFile] {
        paths.map { GitFile(["path": $0, "status": "modified"]) }
    }

    func testReadsEachChangeWithTheLinesAroundIt() throws {
        let changes = try XCTUnwrap(file(diff, parts: 3)).changes
        XCTAssertEqual(changes.map(\.newStart), [15, 19, 42])
        XCTAssertEqual(changes.map(\.oldStart), [15, 18, 41])
        XCTAssertEqual(changes.map(\.removed), [["old total"], ["old tax"], ["gone"]])
        XCTAssertEqual(changes.map(\.added), [["new total", "rounded"], ["new tax"], []])
        XCTAssertEqual(changes[0].before, ["a", "b"])
        XCTAssertEqual(changes[0].after, ["c", "d"])
        XCTAssertEqual(changes[1].after, ["e", "f"])
        let shown = ParsedDiff(changes[1].diff, ext: "ts").lines.filter { $0.kind != .hunk }
        XCTAssertEqual(shown.map(\.text), ["c", "d", "old tax", "new tax", "e", "f"])
        XCTAssertEqual(shown.map(\.newNumber), [17, 18, nil, 19, 20, 21])
        XCTAssertEqual(ParsedDiff(diff, ext: "ts").changeCount, 3)
    }

    func testWindowsLineEndingsAndLinesThatLookLikeHeadersCountTheSame() {
        XCTAssertEqual(file(diff.replacingOccurrences(of: "\n", with: "\r\n"), parts: 3)?.changes.count, 3)
        let sql = "--- a/q.sql\n+++ b/q.sql\n@@ -1,4 +1,3 @@\n--- a note\n x\n-- two\n+++ b\n y"
        XCTAssertEqual(CommitFileChanges.changes(in: sql).map(\.removed), [["-- a note"], ["- two"]])
    }

    func testAFileThatSplitsAnotherWayOnlyGoesInWhole() {
        XCTAssertNil(file(diff, parts: 2))
        XCTAssertNil(CommitFileChanges(nil))
        XCTAssertNil(FilePartsReply(["ok": true, "reqId": "a", "file": NSNull()]).file)
        XCTAssertEqual(FilePartsReply(["ok": false, "reqId": "a", "error": "gone"]).error, "gone")
    }

    func testTicksMakeAFilePartOfTheCommit() throws {
        let file = try XCTUnwrap(file(diff))
        var draft = CommitDraft()
        XCTAssertEqual(draft.ticked("billing.ts", in: file), [0, 1, 2])
        draft.toggleChange("billing.ts", file, 1)
        XCTAssertTrue(draft.inPart("billing.ts"))
        XCTAssertEqual(draft.picks["billing.ts"]?.leftText, "2 of 3 changes")
        XCTAssertFalse(draft.isEmpty)
        let contents = draft.contents(git("a.ts", "billing.ts"))
        XCTAssertEqual(contents.files, ["a.ts"])
        XCTAssertEqual(contents.picks.map(\.path), ["billing.ts"])
        XCTAssertEqual(contents.picks.map(\.added), [2])

        // The file's own checkmark takes all of it, then leaves it out.
        draft.toggle("billing.ts")
        XCTAssertTrue(draft.isEmpty)
        draft.toggle("billing.ts")
        XCTAssertFalse(draft.includes("billing.ts"))
        draft.toggleChange("billing.ts", file, 2)
        XCTAssertEqual(draft.picks["billing.ts"]?.ticked, [2])
        draft.toggleChange("billing.ts", file, 2)
        XCTAssertFalse(draft.includes("billing.ts"))
        XCTAssertNil(draft.picks["billing.ts"])
    }

    func testTheTicksStayOnTheirChangesAndSayWhenOneIsGone() throws {
        let read = try XCTUnwrap(file(diff))
        var draft = CommitDraft()
        draft.toggleChange("billing.ts", read, 0)
        let more = try XCTUnwrap(file(diff.replacingOccurrences(of: "+rounded", with: "+rounded up"), stamp: "2"))
        draft.follow("billing.ts", more, by: .text)
        XCTAssertEqual(draft.picks["billing.ts"]?.ticked, [1, 2])
        XCTAssertNil(draft.movedNotice(git("billing.ts")))

        let retyped = diff.replacingOccurrences(of: "+new tax", with: "+new tax;")
        var formatted = draft
        formatted.follow("billing.ts", file(retyped, stamp: "3"), by: .place)
        XCTAssertEqual(formatted.picks["billing.ts"]?.ticked, [1, 2])
        XCTAssertNil(formatted.movedNotice(git("billing.ts")))

        draft.follow("billing.ts", file(retyped, stamp: "3"), by: .text)
        XCTAssertEqual(draft.picks["billing.ts"]?.ticked, [2])
        XCTAssertEqual(draft.movedNotice(git("billing.ts")), "billing.ts changed. Check which of its changes are ticked.")
        draft.looked(at: "billing.ts")
        XCTAssertNil(draft.movedNotice(git("billing.ts")))

        draft.follow("billing.ts", nil, by: .text)
        XCTAssertFalse(draft.includes("billing.ts"))
        XCTAssertNotNil(draft.movedNotice(git("billing.ts")))
    }

    func testAStoppedCommitNeverGoesAgainWithLessThanWasAsked() throws {
        let read = try XCTUnwrap(file(diff))
        let pick = CommitPick(path: "billing.ts", stamp: "1", ticked: [1], changes: read.changes)
        let stopped = PendingCommit(message: "fix: tax", files: ["a.ts"], picks: [pick], push: true)
        XCTAssertEqual(stopped.paths, ["a.ts", "billing.ts"])
        let formatted = file(diff.replacingOccurrences(of: "+new tax", with: "+new tax;"), stamp: "2")
        XCTAssertEqual(stopped.carried("billing.ts", to: formatted, by: .place)?.picks[0].stamp, "2")
        XCTAssertNil(stopped.carried("billing.ts", to: formatted, by: .text))
        XCTAssertNil(stopped.carried("billing.ts", to: nil, by: .place))
        XCTAssertEqual(stopped.carried("a.ts", to: nil, by: .text), stopped)
    }

    func testThePicksTravelOnlyWhenThereAreSome() throws {
        let read = try XCTUnwrap(file(diff))
        let pick = CommitPick(path: "billing.ts", stamp: "1", ticked: [2, 0], changes: read.changes)
        func frame(_ text: String) throws -> [String: Any] {
            try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        }
        for text in [Wire.gitCommit(project: "p", message: "m", files: ["a.ts"], picks: [pick]),
                     Wire.gitScanSecrets(project: "p", files: ["a.ts"], picks: [pick]),
                     Wire.gitGenMessage(project: "p", files: ["a.ts"], picks: [pick])] {
            let o = try frame(text)
            XCTAssertEqual(o["files"] as? [String], ["a.ts"])
            let parts = try XCTUnwrap(o["parts"] as? [[String: Any]])
            XCTAssertEqual(parts.map { $0["path"] as? String }, ["billing.ts"])
            XCTAssertEqual(parts[0]["stamp"] as? String, "1")
            XCTAssertEqual(parts[0]["parts"] as? [Int], [0, 2])
        }
        XCTAssertNil(try frame(Wire.gitCommit(project: "p", message: "m", files: ["a.ts"]))["parts"])
    }

    func testAnAgentIsToldTheRestIsForLater() throws {
        let read = try XCTUnwrap(file(diff))
        let hook = try XCTUnwrap(CommitHookFailure(["hook": "pre-commit", "output": "bad"]))
        let pick = CommitPick(path: "billing.ts", stamp: "1", ticked: [1], changes: read.changes)
        let prompt = hook.prompt(PendingCommit(message: "fix", files: ["a.ts"], picks: [pick], push: false))
        XCTAssertTrue(prompt.contains("leave the changes uncommitted, so I can commit again."))
        XCTAssertTrue(prompt.hasSuffix("the rest are for later:\n- billing.ts"))
        let whole = hook.prompt(PendingCommit(message: "fix", files: ["a.ts"], push: false))
        XCTAssertTrue(whole.contains("then commit the same files again"))
    }

    func testTheDemoMacCommitsWhatWasPickedAndKeepsTheRest() async throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        func answer(_ type: String, _ request: String) async throws -> [String: Any] {
            replies = []
            server.receive(request)
            let end = Date().addingTimeInterval(3)
            while Date() < end {
                if let o = replies.first(where: { $0["t"] as? String == type }) { return o }
                try? await Task.sleep(nanoseconds: 20_000_000)
            }
            return try XCTUnwrap(nil as [String: Any]?, "no \(type)")
        }
        let path = "components/CheckoutForm.tsx"
        let read = FilePartsReply(try await answer("gitFileParts", Wire.gitFileParts(project: "storefront", path: path, reqId: "a")))
        XCTAssertEqual(read.reqId, "a")
        let form = try XCTUnwrap(read.file)
        XCTAssertGreaterThan(form.changes.count, 3)
        let added = FilePartsReply(try await answer("gitFileParts", Wire.gitFileParts(project: "storefront", path: "lib/payments.ts", reqId: "b")))
        XCTAssertNil(added.file)

        let pick = CommitPick(path: path, stamp: form.stamp, ticked: [0], changes: form.changes)
        let commit = Wire.gitCommit(project: "storefront", message: "m", files: ["README.md"], picks: [pick])
        let done = try await answer("gitCommit", commit)
        XCTAssertEqual(done["ok"] as? Bool, true)
        XCTAssertEqual(server.world.git["storefront"]?.files.map(\.path), [path, "app/checkout/page.tsx", "lib/payments.ts"])
        let left = CommitFileChanges.changes(in: server.demoDiff(project: "storefront", path: path))
        XCTAssertEqual(left.map(\.added), Array(form.changes.map(\.added).dropFirst()))
        XCTAssertEqual(left.map(\.newStart), Array(form.changes.map(\.newStart).dropFirst()))
        XCTAssertEqual(left.first?.oldStart, form.changes[1].newStart)

        // The same picks again are for a file that has moved on.
        let refused = try await answer("gitCommit", commit)
        XCTAssertEqual(refused["error"] as? String, "\(path) changed after you picked its changes. Check it again.")
    }
}
