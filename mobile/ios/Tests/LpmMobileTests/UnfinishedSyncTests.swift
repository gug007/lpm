import XCTest
@testable import LpmMobile

/// A synced copy whose first sync isn't through, marked in the desktop's words.
final class UnfinishedSyncTests: XCTestCase {
    private func sync(_ o: [String: Any]) -> UnfinishedSync? {
        Project(["name": "web-sync", "unfinishedSync": o]).unfinishedSync
    }

    func testEachStateHasItsWords() throws {
        let arriving = try XCTUnwrap(sync(["from": "Mac Studio", "state": "arriving"]))
        XCTAssertEqual(arriving.mark, "Still arriving from Mac Studio")
        XCTAssertEqual(arriving.rest, "Not all files are here yet.")
        XCTAssertFalse(arriving.isHeldUp)

        let waiting = try XCTUnwrap(sync(["from": "Mac Studio", "state": "waiting"]))
        XCTAssertEqual(waiting.mark, "Waiting for Mac Studio")
        XCTAssertEqual(waiting.rest, "The rest of the project comes once it's connected.")

        let stopped = try XCTUnwrap(sync(["from": "Mac Studio", "state": "stopped", "why": "Not enough disk space."]))
        XCTAssertEqual(stopped.mark, "Not finished")
        XCTAssertEqual(stopped.lead + " " + stopped.rest, "Not finished, so files are missing. Not enough disk space.")
        XCTAssertTrue(stopped.isHeldUp)
    }

    func testAWholeProjectAndAnOlderMacHaveNone() {
        XCTAssertNil(Project(["name": "web"]).unfinishedSync)
        XCTAssertNil(sync([:]))
    }

    func testAnUnknownStateReadsAsArriving() {
        XCTAssertEqual(sync(["from": "Mac Studio", "state": "later"])?.state, .arriving)
    }
}
