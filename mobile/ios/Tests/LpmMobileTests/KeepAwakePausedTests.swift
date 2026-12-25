import XCTest
@testable import LpmMobile

/// Keep awake that is on but doesn't hold the Mac says it's paused, why, and what
/// that leaves at risk, in the words of the Mac's own card.
final class KeepAwakePausedTests: XCTestCase {
    private func state(_ power: String, mode: String = "agents", agents: Int = 2) throws -> MacKeepAwake {
        try XCTUnwrap(MacKeepAwake(["mode": mode, "active": true, "agents": agents, "floor": 20, "power": power]))
    }

    func testOnBatteryItNamesTheAgentsAtRiskAndWhereTheSettingIs() throws {
        let paused = try state("battery")
        XCTAssertEqual(paused.pausedNote(macName: "Studio"),
                       "On battery, so Studio can sleep while 2 agents are working.")
        XCTAssertEqual(paused.batteryHint(noun: "PC"), "Turn on “On battery too” on the PC to keep it awake.")
        XCTAssertEqual(paused.badge(left: nil), "Paused")
        XCTAssertFalse(paused.isOn)
    }

    func testTheOtherReasons() throws {
        XCTAssertEqual(try state("low", agents: 1).pausedNote(macName: "Studio"),
                       "Battery at 20% or less, so Studio can sleep while 1 agent is working.")
        XCTAssertEqual(try state("battery", mode: "always", agents: 0).pausedNote(macName: "Studio"),
                       "On battery, so Studio can sleep.")
        let failed = try state("failed")
        XCTAssertEqual(failed.pausedNote(macName: "Studio"),
                       "Couldn't keep Studio awake. Turn it off and on to try again.")
        XCTAssertNil(failed.batteryHint(noun: "Mac"))
        XCTAssertNil(try state("low").batteryHint(noun: "Mac"))
    }

    func testWhileItHoldsOrIsOffNothingIsPaused() throws {
        let held = try state("awake")
        XCTAssertNil(held.pausedNote(macName: "Studio"))
        XCTAssertTrue(held.isOn)
        XCTAssertEqual(held.badge(left: nil), "2 agents")
        let off = try state("battery", mode: "off")
        XCTAssertNil(off.pausedNote(macName: "Studio"))
        XCTAssertNil(off.badge(left: nil))
    }
}
