import XCTest
@testable import LpmMobile

/// A pull request that gets new commits while it's being reviewed: the review and
/// its notes stay on the code they were written about.
@MainActor
final class PrReviewPushTests: XCTestCase {
    private let key = PrKey(project: "storefront", number: 418)
    private let before = "@@ -1,3 +1,4 @@\n const a = 1\n+const retries = 5\n }\n }"
    private let after = "@@ -1,3 +1,6 @@\n const a = 1\n+const base = 500\n+const jitter = 2\n+const retries = 5\n }\n }"

    private func details(_ store: PrReviewStore, head: String) {
        store.apply(PrReply(["t": "prReview", "project": key.project, "number": key.number, "ok": true,
                             "pr": ["number": key.number, "state": "OPEN", "headSha": head]]))
    }

    private func files(_ store: PrReviewStore, commit: String, _ diff: String) {
        store.apply(PrReply(["t": "prFiles", "project": key.project, "number": key.number, "ok": true,
                             "commit": commit,
                             "files": [["path": "retry.ts", "status": "modified", "additions": 1, "diff": diff]]]))
    }

    private func sent(_ store: PrReviewStore) -> (commit: String?, lines: [Int]) {
        let review = store.review(key)
        return (review["commit"] as? String, (review["notes"] as? [[String: Any]] ?? []).compactMap { $0["line"] as? Int })
    }

    func testAReviewIsLeftOnTheCommitItsFilesAreOf() {
        let store = AppModel().prReview
        details(store, head: "aaa")
        files(store, commit: "aaa", before)
        store.setNote(key, PrLineNote(path: "retry.ts", line: 2, side: .right, body: "Why 5?"))
        details(store, head: "bbb")
        XCTAssertEqual(sent(store).commit, "aaa")
        XCTAssertEqual(sent(store).lines, [2])
    }

    func testNotesFollowTheirCodeIntoTheNewFiles() {
        let store = AppModel().prReview
        files(store, commit: "aaa", before)
        store.setNote(key, PrLineNote(path: "retry.ts", line: 2, side: .right, body: "Why 5?"))
        files(store, commit: "bbb", after)
        XCTAssertEqual(sent(store).commit, "bbb")
        XCTAssertEqual(sent(store).lines, [4])
        XCTAssertNil(store.drafts[key])
    }

    func testANoteWhoseCodeIsGoneGoesIntoTheSummary() {
        let store = AppModel().prReview
        files(store, commit: "aaa", before)
        store.drafts[key] = PrReviewDraft(verdict: .changes, body: "Nearly there.")
        store.setNote(key, PrLineNote(path: "retry.ts", line: 2, side: .right, body: " Why 5? "))
        files(store, commit: "bbb", "@@ -1,3 +1,3 @@\n const a = 1\n }\n }")
        XCTAssertEqual(sent(store).lines, [])
        XCTAssertEqual(store.drafts[key]?.verdict, .changes)
        XCTAssertEqual(store.drafts[key]?.body, "Nearly there.\n\n`retry.ts` line 2: Why 5?")
    }

    /// Two lines read the same here, so only the code beside them says which it was.
    func testANoteOnARepeatedLineNeverMovesToAnotherOne() {
        let store = AppModel().prReview
        files(store, commit: "aaa", "@@ -1,2 +1,4 @@\n+if (a) {\n+}\n+if (b) {\n+}")
        store.setNote(key, PrLineNote(path: "retry.ts", line: 4, side: .right, body: "Empty?"))
        files(store, commit: "bbb", "@@ -1,2 +1,5 @@\n+// new\n+if (a) {\n+}\n+if (b) {\n+}")
        XCTAssertEqual(sent(store).lines, [5])
        files(store, commit: "ccc", "@@ -1,2 +1,4 @@\n+x()\n+}\n+y()\n+}")
        XCTAssertEqual(sent(store).lines, [])
        XCTAssertEqual(store.drafts[key]?.body, "`retry.ts` line 5: Empty?")
    }

    func testANoteWrittenWhileTheFilesChangedLandsOnItsCode() {
        let store = AppModel().prReview
        files(store, commit: "aaa", before)
        files(store, commit: "bbb", after)
        store.setNote(key, PrLineNote(path: "retry.ts", line: 2, side: .right, body: "Why 5?"), on: "aaa")
        XCTAssertEqual(sent(store).lines, [4])
        store.setNote(key, PrLineNote(path: "retry.ts", line: 2, side: .right, body: "Why 5?"), on: "older")
        XCTAssertEqual(sent(store).lines, [4])
        XCTAssertEqual(store.drafts[key]?.body, "`retry.ts` line 2: Why 5?")
    }

    func testTheSameVerdictTwiceIsToldTwice() {
        let model = AppModel()
        let approved = PrReply(["t": "prSubmitReview", "project": key.project, "number": key.number, "ok": true,
                                "verdict": "approve"])
        model.prReview.apply(approved)
        XCTAssertEqual(model.prReview.submitted[key], .approve)
        model.prReview.closedOnSubmitted(key)
        XCTAssertNil(model.prReview.submitted[key])
        model.prReview.apply(approved)
        XCTAssertEqual(model.prReview.submitted[key], .approve)
    }

    func testNewCommitsAreSaidUntilTheFilesAreOpened() {
        let store = AppModel().prReview
        files(store, commit: "aaa", before)
        XCTAssertFalse(store.newCommits.contains(key))
        files(store, commit: "aaa", before)
        XCTAssertFalse(store.newCommits.contains(key))
        files(store, commit: "bbb", after)
        XCTAssertTrue(store.newCommits.contains(key))
        store.openedFiles(key)
        XCTAssertFalse(store.newCommits.contains(key))
    }

    func testAReviewCutOffByADroppedLinkIsNotOfferedAsUnsent() {
        let store = AppModel().prReview
        store.submitting = [key]
        store.handleConnectionReset()
        XCTAssertTrue(store.submitting.isEmpty)
        XCTAssertEqual(store.submitErrors[key]?.contains("didn't say whether your review went through"), true)
    }

    func testFreshReviewersKeepWhatWasChangedByHand() {
        let old = PrReviewerChoices(["requested": ["ana", "ben"]])
        let new = PrReviewerChoices(["requested": ["ben", "cy"]])
        XCTAssertEqual(new.keeping(nil, from: nil), ["ben", "cy"])
        XCTAssertEqual(new.keeping(["ana", "ben"], from: old), ["ben", "cy"])
        XCTAssertEqual(new.keeping(["ana", "ben", "dee"], from: old), ["ben", "cy", "dee"])
        XCTAssertEqual(new.keeping(["ana"], from: old), ["cy"])
    }

    func testAPushTakesViewedOffOnlyTheFilesItChanged() throws {
        let store = AppModel().prReview
        func take(_ commit: String, _ held: [(String, String?)]) {
            store.apply(PrReply(["t": "prFiles", "project": key.project, "number": key.number, "ok": true,
                                 "commit": commit,
                                 "files": held.map { path, contents in
                                     contents.map { ["path": path, "contents": $0] } ?? ["path": path]
                                 }]))
        }
        func file(_ path: String) throws -> PrFile {
            try XCTUnwrap(store.files[key]?.first { $0.path == path })
        }

        take("aaa", [("retry.ts", "1"), ("queue.ts", "2"), ("old.ts", nil)])
        for path in ["retry.ts", "queue.ts", "old.ts"] {
            store.toggleViewed(key, try file(path))
            XCTAssertTrue(store.isViewed(key, try file(path)), path)
        }

        take("bbb", [("retry.ts", "9"), ("queue.ts", "2"), ("old.ts", nil)])
        XCTAssertFalse(store.isViewed(key, try file("retry.ts")))
        XCTAssertTrue(store.changedSinceViewed(key, try file("retry.ts")))
        XCTAssertTrue(store.isViewed(key, try file("queue.ts")))
        XCTAssertTrue(store.changedSinceViewed(key, try file("old.ts")))

        store.toggleViewed(key, try file("retry.ts"))
        XCTAssertTrue(store.isViewed(key, try file("retry.ts")))
        store.toggleViewed(key, try file("retry.ts"))
        XCTAssertFalse(store.changedSinceViewed(key, try file("retry.ts")))
    }
}
