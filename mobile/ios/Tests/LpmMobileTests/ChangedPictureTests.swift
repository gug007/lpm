import CoreGraphics
import UIKit
import XCTest
@testable import LpmMobile

final class ChangedPictureTests: XCTestCase {
    private func picture(_ status: String = "modified", path: String = "public/logo.png", oldPath: String? = nil,
                         review: ChangedPicture.Review = .working) -> ChangedPicture? {
        ChangedPicture(project: "storefront", path: path, status: status, oldPath: oldPath, review: review)
    }

    func testOnlyAPictureIsShownAsOne() {
        XCTAssertNotNil(picture(path: "a/Shot.PNG"))
        XCTAssertNotNil(picture(path: "favicon.ico"))
        XCTAssertNil(picture(path: "logo.svg"))
        XCTAssertNil(picture(path: "archive.zip"))
        XCTAssertNil(picture(path: "png"))
    }

    func testAnAddedOrDeletedPictureHasOneVersion() {
        XCTAssertEqual(picture("added")?.sides, [.new])
        XCTAssertEqual(picture("untracked")?.sides, [.new])
        XCTAssertEqual(picture("deleted")?.sides, [.old])
        XCTAssertEqual(picture("renamed")?.sides, [.old, .new])
    }

    func testEachReviewSaysWhichItIs() {
        let commit = picture("renamed", oldPath: "logo.png", review: .commit("abc123"))!.wire(.old)
        XCTAssertEqual(commit as NSDictionary, ["from": "commit", "side": "old", "status": "renamed",
                                                "oldPath": "logo.png", "commit": "abc123"])
        XCTAssertEqual(picture(review: .pr(42))!.wire(.new) as NSDictionary,
                       ["from": "pr", "side": "new", "status": "modified", "number": 42])
        XCTAssertEqual(picture(review: .branch)!.wire(.new)["from"] as? String, "branch")
        XCTAssertEqual(picture()!.wire(.new)["from"] as? String, "working")
    }

    func testAChunkAsksForTheVersion() throws {
        let sent = Wire.fileChunk(reqId: "r", project: "storefront", path: "logo.png", offset: 0, length: 9,
                                  git: picture()!.wire(.old))
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sent.utf8)) as? [String: Any])
        XCTAssertEqual((o["git"] as? [String: Any])?["side"] as? String, "old")
        let plain = Wire.fileChunk(reqId: "r", project: "storefront", path: "logo.png", offset: 0, length: 9)
        XCTAssertFalse(plain.contains("\"git\""))
    }

    func testBothPicturesAreDrawnAtOneScale() {
        let sizes = ChangedPicture.layers(CGSize(width: 100, height: 100), CGSize(width: 200, height: 400),
                                          in: CGSize(width: 1000, height: 200))
        XCTAssertEqual(sizes.stage, CGSize(width: 100, height: 200))
        XCTAssertEqual(sizes.before, CGSize(width: 50, height: 50))
        XCTAssertEqual(sizes.after, CGSize(width: 100, height: 200))
        let small = ChangedPicture.layers(CGSize(width: 16, height: 16), CGSize(width: 32, height: 32),
                                          in: CGSize(width: 300, height: 200))
        XCTAssertEqual(small.stage, CGSize(width: 32, height: 32))
    }

    func testTheDemoHasTheCartIconBeforeAndAfter() {
        let redrawn = "9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634"
        let added = "c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056"
        func version(_ commit: String, _ side: ChangedPicture.Side) -> Data? {
            DemoPictures.version(path: DemoPictures.cartIcon,
                                 git: picture(review: .commit(commit))!.wire(side))
        }
        XCTAssertNotNil(UIImage(data: version(redrawn, .new)!))
        XCTAssertEqual(version(redrawn, .old), version(added, .new))
        XCTAssertNotEqual(version(redrawn, .old), version(redrawn, .new))
        XCTAssertNil(version(added, .old))
    }
}
