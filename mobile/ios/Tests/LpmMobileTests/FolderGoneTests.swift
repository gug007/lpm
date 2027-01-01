import XCTest
@testable import LpmMobile

/// A project whose folder was moved or deleted outside lpm.
final class FolderGoneTests: XCTestCase {
    private func project(_ json: String) throws -> Project {
        Project(try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]))
    }

    func testNothingStartsWhileTheFolderIsGone() throws {
        let gone = try project(#"{"name": "auth", "folderGone": "~/Projects/auth-service"}"#)
        XCTAssertTrue(gone.startWaits)
        XCTAssertEqual(gone.folderGone.map(FolderGone.text),
                       "lpm can't find ~/Projects/auth-service. It may have been moved or deleted.")
    }

    func testWhatItAlreadyRunsCanBeStopped() throws {
        XCTAssertFalse(try project(#"{"name": "auth", "running": true, "folderGone": "~/auth"}"#).startWaits)
    }

    func testAFolderInPlaceAndAnOlderMacSayNothing() throws {
        XCTAssertNil(try project(#"{"name": "auth"}"#).folderGone)
        XCTAssertFalse(try project(#"{"name": "auth", "folderGone": ""}"#).startWaits)
    }
}
