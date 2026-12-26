import XCTest
@testable import LpmMobile

/// The number on the app icon (PROTOCOL.md, The number on the app icon).
final class AgentIconCountTests: XCTestCase {
    private func sent(_ waiting: Int, at: Int) -> AgentIconCount.Count { .init(waiting: waiting, at: at) }

    func testAPushSaysHowManyWaitAndWhenTheyWereCounted() {
        XCTAssertEqual(AgentIconCount.Count(["serverId": "a", "waiting": 2, "waitingAt": 7]), sent(2, at: 7))
        XCTAssertNil(AgentIconCount.Count(["serverId": "a", "status": "Done"]), "a Mac that sends no count")
        XCTAssertNil(AgentIconCount.Count(["waiting": -1, "waitingAt": 7]))
    }

    func testTheIconShowsEveryMacsAgents() {
        var macs: [String: AgentIconCount.Count] = [:]
        macs.take(sent(2, at: 5), from: "a")
        macs.take(sent(1, at: 3), from: "b")
        XCTAssertEqual(macs.total, 3)
        macs.take(sent(0, at: 6), from: "a")
        XCTAssertEqual(macs.total, 1)
    }

    func testAPushThatArrivesLateDoesNotPutAnOlderCountBack() {
        var macs: [String: AgentIconCount.Count] = [:]
        macs.take(sent(0, at: 9), from: "a")
        macs.take(sent(2, at: 8), from: "a")
        XCTAssertEqual(macs.total, 0)
        macs.take(sent(1, at: 9), from: "a")
        XCTAssertEqual(macs.total, 1)
    }

    func testTheRegistrationAsksForTheCount() throws {
        func notify(_ count: Bool) throws -> [String: Any] {
            let frame = Wire.apnsToken(token: "t", env: "sandbox", key: "k", notifyWaiting: true, notifyDone: true,
                                       notifyError: true, notifyAutomationStarted: false,
                                       notifyAutomationDone: true, notifyAutomationError: true,
                                       notifyWeeklyRecap: true, notifyCi: true, notifyDisk: true,
                                       notifyCount: count)
            let object = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(frame.utf8)) as? [String: Any])
            return try XCTUnwrap(object["notify"] as? [String: Any])
        }
        XCTAssertEqual(try notify(true)["count"] as? Bool, true)
        XCTAssertEqual(try notify(false)["count"] as? Bool, false)
    }

    func testTheMacsAnswerBringsItsCount() {
        guard case .apnsToken(let ok, let count) = Wire.Inbound.parse(#"{"t":"apnsToken","ok":true,"waiting":3,"waitingAt":4}"#)
        else { return XCTFail("not an answer") }
        XCTAssertTrue(ok)
        XCTAssertEqual(count, sent(3, at: 4))
    }
}
