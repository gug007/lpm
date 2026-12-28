import XCTest
@testable import LpmMobile

final class MergedCopiesTests: XCTestCase {
    private func project(_ name: String, of parent: String = "", _ more: [String: Any] = [:]) -> Project {
        Project(["name": name, "parentName": parent].merging(more) { $1 })
    }

    private func merged(_ frame: String) -> [MergedCopy] {
        guard case let .mergedCopies(copies) = Wire.Inbound.parse(frame) else { return [] }
        return copies
    }

    func testOnlyCopiesThatLoseNothingAndRestAreOffered() {
        let copies = merged("""
        {"t":"mergedCopies","copies":[
          {"project":"done","number":7,"title":"Fix","clean":true},
          {"project":"edited","number":8,"title":"","clean":false},
          {"project":"busy","number":9,"title":"","clean":true},
          {"project":"later","number":10,"title":"","clean":true},
          {"project":"shop","number":11,"title":"","clean":true}]}
        """)
        XCTAssertEqual(copies.count, 5)
        let busy: [String: Any] = ["statusEntries": [["key": "claude_code", "value": "Running"]]]
        let projects = [project("shop"), project("done", of: "shop"), project("edited", of: "shop"),
                        project("busy", of: "shop", busy), project("later", of: "shop"), project("open", of: "shop")]
        let offered = MergedOffer.offered(projects, merged: copies, dismissed: ["later": 10, "done": 6])
        XCTAssertEqual(offered.map(\.name), ["done"])
    }

    func testTheOfferReadsAsTheDesktops() {
        let shop = project("shop", of: "", ["label": "storefront"])
        let a = project("a", of: "shop"), b = project("b", of: "shop"), c = project("c", of: "blog")
        XCTAssertEqual(MergedOffer.text([a, b], in: [shop, a, b]), "2 copies of storefront are merged.")
        XCTAssertEqual(MergedOffer.text([a], in: [shop, a]), "1 copy of storefront is merged.")
        XCTAssertEqual(MergedOffer.text([a, c], in: [shop, a, c]), "2 copies are merged.")
        XCTAssertEqual(MergedOffer.removeLabel(2), "Remove 2 copies")
        XCTAssertEqual(MergedOffer.removeLabel(1), "Remove 1 copy")
    }

    func testCommitsNothingElseHasAreCountedAsTheMacSaysThem() {
        let snapshot = { (only: [String: Any]?) in
            GitSnapshot(["isRepo": true, "hasUpstream": true, "ahead": 2].merging(only.map { ["onlyHere": $0] } ?? [:]) { $1 })
        }
        XCTAssertEqual(CopyRemoval.unsavedWork(snapshot(nil)).map(\.text), ["2 commits not pushed"])
        XCTAssertEqual(CopyRemoval.unsavedWork(snapshot(["commits": 0, "offHead": 0])).map(\.text), [])
        let left = snapshot(["commits": 3, "offHead": 1])
        XCTAssertEqual(CopyRemoval.unsavedWork(left).map(\.text), ["3 commits found nowhere else"])
        XCTAssertEqual(CopyRemoval.unsavedWork(left, merged: true).map(\.text), ["1 commit found nowhere else"])
    }

    func testTheConfirmationNamesEachCopyAndWhatIsLeftInIt() {
        let tree = project("fix", of: "shop", ["worktree": true])
        let copy = project("a", of: "shop")
        let going = [tree, copy].map {
            CopyRemoval.Going(project: $0, snapshot: GitSnapshot(["isRepo": false]), checking: false, cleanup: "make drop")
        }
        XCTAssertEqual(CopyRemoval.title(2), "Remove 2 duplicates?")
        XCTAssertEqual(CopyRemoval.deletes(2), "This deletes 2 copies and their folders from disk. This can't be undone.")
        XCTAssertNil(CopyRemoval.riskNote(going))
        XCTAssertEqual(going.map(CopyRemoval.rowNote), [nil, nil])
        XCTAssertEqual(CopyRemoval.cleanupNote(going.map(\.cleanup)), "Their cleanup script runs first: make drop")
        XCTAssertEqual(CopyRemoval.deletes(tree),
                       "This deletes “fix”: its worktree folder, everything inside it, and its branch lpm/fix. This can't be undone.")
    }
}
