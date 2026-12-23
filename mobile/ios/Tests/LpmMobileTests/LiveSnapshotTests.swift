import XCTest
@testable import LpmMobile

final class LiveSnapshotTests: XCTestCase {
    private func decoded(_ json: String) throws -> LiveSnapshot {
        try JSONDecoder().decode(LiveSnapshot.self, from: Data(json.utf8))
    }

    func testTheMacsUpdateIsHeardWhenItWasSent() throws {
        let sent = try decoded(#"{"live":true,"waiting":0,"working":1,"agents":[],"ts":1760000000000}"#)
        XCTAssertEqual(sent.heardAt, Date(timeIntervalSince1970: 1_760_000_000))
        XCTAssertNil(try decoded(#"{"live":true}"#).heardAt)
    }

    func testTheAppsOwnReadingCarriesWhenItWasRead() throws {
        let read = Date(timeIntervalSince1970: 1_760_000_300)
        let reading = try JSONEncoder().encode(LiveSnapshot(live: true, waiting: 1, working: 0, agents: []).read(at: read))
        XCTAssertEqual(try JSONDecoder().decode(LiveSnapshot.self, from: reading).heardAt, read)
    }
}
