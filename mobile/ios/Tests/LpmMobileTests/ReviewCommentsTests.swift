import XCTest
@testable import LpmMobile

/// Comments on a project's changes: what the agent gets, and that they stay on the
/// code they're about while it keeps changing.
@MainActor
final class ReviewCommentsTests: XCTestCase {
    private let before = "@@ -1,3 +1,4 @@\n const a = 1\n+const retries = 5\n }\n }"
    private let after = "@@ -1,3 +1,6 @@\n const a = 1\n+const base = 500\n+const jitter = 2\n+const retries = 5\n }\n }"

    private func comment(_ path: String = "retry.ts", line: Int? = 2, side: PrLineNote.Side = .right,
                         code: String = "const retries = 5", _ body: String = "Why 5?") -> ReviewComment {
        ReviewComment(path: path, side: side, line: line, code: code, body: body)
    }

    private func reviewing(_ diff: String, in model: AppModel, key: String = "storefront") {
        model.git.applyDiff(key, path: "retry.ts", result: GitDiffResult(diff: diff, binary: false, truncated: false), error: nil)
    }

    func testThePromptReadsAsTheDesktopsDoes() {
        XCTAssertEqual(ReviewComment.prompt([
            comment("src/b.ts", line: 40, code: "one  ", "Split this up."),
            comment("src/a.ts", line: 12, code: "const token = read();", " Rename to sessionToken. "),
        ]), """
        I reviewed your changes and left 2 comments. Please address each one:

        src/a.ts:12
        > const token = read();
        Rename to sessionToken.

        src/b.ts:40
        > one
        Split this up.
        """)
        XCTAssertEqual(ReviewComment.prompt([comment("src/a.ts", line: 7, side: .left, code: "gone()", "Why remove this?")]),
                       "I reviewed your changes and left a comment. Please address it:\n\n"
                           + "src/a.ts:7 (old version)\n> gone()\nWhy remove this?")
        XCTAssertTrue(ReviewComment.prompt([comment(line: nil, code: "", "Hm")]).hasSuffix("\n\nretry.ts\nHm"))
    }

    func testARemovedLineGoesByItsOldNumberAndAHunkTakesNone() {
        let lines = ParsedDiff.parse("@@ -3,2 +9,2 @@ body\n-gone()\n+here()\n same()")
        XCTAssertNil(ReviewComment(path: "a.ts", on: lines[0]))
        XCTAssertEqual(lines.dropFirst().compactMap { ReviewComment(path: "a.ts", on: $0)?.line }, [3, 9, 10])
        XCTAssertEqual(lines.dropFirst().compactMap { ReviewComment(path: "a.ts", on: $0)?.side }, [.left, .right, .right])
    }

    func testACommentFollowsItsCodeAndLosesItsLineWhenTheCodeGoes() {
        let model = AppModel()
        reviewing(before, in: model)
        model.reviewComments.save(comment(), in: "storefront", on: before)
        reviewing(after, in: model)
        XCTAssertEqual(model.reviewComments.all("storefront").map(\.line), [4])
        reviewing("@@ -1,3 +1,3 @@\n const a = 1\n }\n }", in: model)
        XCTAssertEqual(model.reviewComments.all("storefront").map(\.line), [nil])
        XCTAssertEqual(model.reviewComments.all("storefront").map(\.body), ["Why 5?"])
    }

    func testACommentWrittenWhileTheFileChangedGoesOnTheCodeItWasWrittenOn() {
        let model = AppModel()
        reviewing(after, in: model)
        model.reviewComments.save(comment(), in: "storefront", on: before)
        XCTAssertEqual(model.reviewComments.all("storefront").map(\.line), [4])
    }

    func testSavingNoWordsTakesTheCommentAway() {
        let store = AppModel().reviewComments
        var mine = comment()
        store.save(mine, in: "storefront", on: nil)
        mine.body = "  "
        store.save(mine, in: "storefront", on: nil)
        XCTAssertTrue(store.all("storefront").isEmpty)
    }

    func testBothScopesGoTogetherAndStayUntilTheTerminalTookThem() {
        let model = AppModel(), store = model.reviewComments
        let branch = GitExtrasStore.branchKey("storefront")
        var first = comment()
        store.save(first, in: "storefront", on: nil)
        store.save(comment("a.ts", line: 1, "Rename"), in: branch, on: nil)
        store.save(comment("other.ts"), in: "blog", on: nil)
        XCTAssertTrue(store.comments("storefront", path: "a.ts").isEmpty)

        XCTAssertTrue(store.take("storefront", for: "t1")?.contains("left 2 comments") == true)
        XCTAssertEqual(store.all("storefront").count, 2)
        first.body = "Why 5, not 3?"
        store.save(first, in: "storefront", on: nil)
        store.delivered("t1")
        XCTAssertEqual(store.all("storefront").map(\.body), ["Why 5, not 3?"])
        XCTAssertEqual(store.all("blog").count, 1)
    }

    func testSendingToAnotherTabTakesTheMessageBackFromTheFirst() {
        let model = AppModel(), store = model.reviewComments
        store.save(comment(), in: "storefront", on: nil)
        model.pendingAgentPrompt["t1"] = store.take("storefront", for: "t1")
        model.pendingAgentPrompt["t2"] = store.take("storefront", for: "t2")
        XCTAssertEqual(Array(model.pendingAgentPrompt.keys), ["t2"])
        XCTAssertEqual(store.lastSentTo["storefront"], "t2")
        store.delivered("t1")
        XCTAssertEqual(store.all("storefront").count, 1)
    }

    func testABlockIsCutUnderItsCommentedLines() {
        let parsed = ParsedDiff("@@ -1,2 +1,4 @@\n a\n+b\n+c\n d", ext: "ts")
        let block = parsed.blocks[0]
        let pieces = block.split(after: [block.lines[1].id])
        XCTAssertEqual(pieces.map { $0.lines.map(\.kind) }, [[.context, .added], [.added, .context]])
        XCTAssertEqual(pieces.map { String($0.code.characters) }.joined(separator: "\n"), String(block.code.characters))
        XCTAssertEqual(pieces.map { String($0.gutter.characters) }.joined(separator: "\n"), String(block.gutter.characters))
        XCTAssertEqual(block.split(after: []).count, 1)
    }
}
