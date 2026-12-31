import XCTest
@testable import LpmMobile

/// What holds the Mac, in the words of its own Keep awake menu.
final class KeepAwakeWordsTests: XCTestCase {
    private func line(_ more: [String: Any], left: TimeInterval? = nil) throws -> String {
        let base: [String: Any] = ["mode": "agents", "active": true, "power": "awake", "tailMinutes": 5, "countWaiting": true]
        return try XCTUnwrap(MacKeepAwake(base.merging(more) { $1 })).line(left: left, now: .now)
    }

    func testWaitingAgentsAreToldFromThoseAtWork() throws {
        XCTAssertEqual(try line(["agents": 3, "waiting": 1]),
                       "2 agents working, 1 waiting for you. Stays awake 5 min after the last one finishes.")
        XCTAssertEqual(try line(["agents": 1, "waiting": 1, "sleepAfter": true]),
                       "1 agent waits for you. Stays awake 5 min after the last one finishes, then goes to sleep.")
        XCTAssertEqual(try line(["agents": 0, "waiting": 1, "countWaiting": false], left: 221),
                       "1 agent waits for you. Can sleep in 3:41 unless you answer.")
        XCTAssertEqual(try line(["agents": 0, "waiting": 2, "countWaiting": false]),
                       "2 agents wait for you. Stays awake once one works again.")
    }

    func testASetTimeSaysWhatComesAfterIt() throws {
        XCTAssertTrue(try line(["mode": "timed", "agentsAfter": true], left: 7200).hasSuffix("2 h left, then while agents work."))
        let agents = try XCTUnwrap(MacKeepAwake(["mode": "agents", "countWaiting": true]))
        XCTAssertEqual(agents.afterSetTime, "then while agents work")
        let older = try XCTUnwrap(MacKeepAwake(["mode": "agents"]))
        XCTAssertEqual(older.afterSetTime, "then sleeps on its usual schedule")
    }

    func testOffNamesWhatStillHoldsIt() throws {
        let off: [String: Any] = ["mode": "off", "active": false]
        XCTAssertEqual(try line(off.merging(["reach": "phones"]) { $1 }), "Only remote control keeps it awake.")
        XCTAssertEqual(try line(off.merging(["sharing": true]) { $1 }), "Only a shared tab keeps it awake.")
        XCTAssertEqual(try line(off.merging(["sharing": true, "power": "battery"]) { $1 }), "Sleeps on its usual schedule.")
    }

    func testOnlyAgentsAtWorkAreAtRiskOnBattery() throws {
        let state = try XCTUnwrap(MacKeepAwake(["mode": "agents", "active": true, "power": "battery", "agents": 2,
                                                "waiting": 1, "countWaiting": true]))
        XCTAssertEqual(state.pausedNote(macName: "Studio"), "On battery, so Studio can sleep while 1 agent is working.")
    }
}
