import XCTest
@testable import LpmMobile

final class LimitStopTests: XCTestCase {
    private let now = 1_800_000_000_000.0

    private func weekly(_ more: [String: Any] = [:]) -> LimitStop {
        LimitStop(["kind": "limit", "account": "default", "accountLabel": "Main login", "window": "weekly",
                   "resetsAt": 1_800_000_000 + 62 * 3600].merging(more) { _, new in new })!
    }

    private func opus(_ more: [String: Any] = [:]) -> LimitStop {
        LimitStop(["kind": "model", "account": "default", "accountLabel": "Main login", "model": "Opus",
                   "resetsAt": 1_800_000_000 + 3 * 86_400].merging(more) { _, new in new })!
    }

    private func frame(_ text: String) throws -> [String: String]? {
        try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: String]
    }

    func testAModelLimitNamesTheModelToSwitchTo() {
        let stop = opus(["switchTo": ["model": "sonnet", "label": "Sonnet"]])
        XCTAssertEqual(stop.switchTo, .init(model: "sonnet", label: "Sonnet"))
        XCTAssertEqual(stop.detail(now: now), "This account still works with other models.")
        XCTAssertNil(opus(["switchTo": ["label": "Sonnet"]]).switchTo)
    }

    func testAnOlderMacsModelLimitPointsToModel() {
        XCTAssertNil(opus().switchTo)
        XCTAssertEqual(opus().detail(now: now), "This account still works with other models. Type /model to switch.")
    }

    func testALimitContinuesAtItsResetUnlessTheTabMovesOrItIsSet() {
        let at = now + 62 * 3_600_000 + 30_000
        let stop = weekly(["continueAt": Int(at)])
        XCTAssertEqual(stop.continuesAt(moves: false), at)
        XCTAssertNil(stop.continuesAt(moves: true))
        XCTAssertNil(weekly().continuesAt(moves: false))
        let set = weekly(["continueAt": Int(at), "continues": ["id": "sl-1", "at": Int(at)]])
        XCTAssertEqual(set.continues, .init(id: "sl-1", at: at))
        XCTAssertNil(set.continuesAt(moves: false))
        XCTAssertNil(weekly(["continues": ["at": Int(at)]]).continues)
    }

    func testTheTabsOneLimitStoppedAreCountedPastOne() {
        XCTAssertEqual(weekly(["alike": 3]).alike, 3)
        XCTAssertNil(weekly(["alike": 1]).alike)
        XCTAssertNil(weekly().alike)
        XCTAssertTrue(Wire.continueAtReset(project: "web", id: "lpm-3", all: true).contains(#""all":true"#))
    }

    func testWithoutItsWaysOnAStopIsTheOneAnOlderMacLists() {
        let more: [String: Any] = ["continueAt": Int(now), "alike": 3, "continues": ["id": "sl-1", "at": Int(now)]]
        XCTAssertNotEqual(weekly(more), weekly())
        XCTAssertEqual(weekly(more).plain, weekly())
        XCTAssertEqual(opus(["switchTo": ["model": "sonnet", "label": "Sonnet"]]).plain, opus())
    }

    func testTheDayIsNamedPastMidnight() throws {
        let cal = Calendar.current
        let today = try XCTUnwrap(cal.date(bySettingHour: 14, minute: 0, second: 0,
                                           of: Date(timeIntervalSince1970: now / 1000)))
        func words(_ days: Int, _ hour: Int) throws -> (String, Date) {
            let day = try XCTUnwrap(cal.date(byAdding: .day, value: days, to: today))
            let date = try XCTUnwrap(cal.date(bySettingHour: hour, minute: 8, second: 0, of: day))
            return (LimitStop.whenWords(date.timeIntervalSince1970 * 1000, now: today.timeIntervalSince1970 * 1000), date)
        }
        func clock(_ date: Date) -> String { date.formatted(date: .omitted, time: .shortened) }
        let (tonight, a) = try words(0, 23)
        XCTAssertEqual(tonight, "at \(clock(a))")
        let (tomorrow, b) = try words(1, 2)
        XCTAssertEqual(tomorrow, "tomorrow \(clock(b))")
        let (later, c) = try words(3, 2)
        XCTAssertEqual(later, "\(c.formatted(.dateTime.weekday(.abbreviated))) \(clock(c))")
    }

    func testTheWaysOnAreAskedOfTheMacAndAFailureSaysWhy() throws {
        XCTAssertEqual(try frame(Wire.continueWithModel(project: "web", id: "lpm-3")),
                       ["t": "continueWithModel", "project": "web", "id": "lpm-3"])
        XCTAssertEqual(try frame(Wire.continueAtReset(project: "web", id: "lpm-3")),
                       ["t": "continueAtReset", "project": "web", "id": "lpm-3"])
        for t in ["continueWithModel", "continueAtReset"] {
            guard case .unknown = Wire.Inbound.parse(#"{"t":"\#(t)","ok":true,"project":"web","id":"lpm-3"}"#) else {
                return XCTFail("a done \(t) carries nothing")
            }
            guard case let .limitWayFailed(error) = Wire.Inbound.parse(
                #"{"t":"\#(t)","ok":false,"error":"That limit is over. Send a message to go on."}"#) else {
                return XCTFail("\(t) not read as failed")
            }
            XCTAssertEqual(error, "That limit is over. Send a message to go on.")
        }
    }

    func testDemoSwitchesTheModelAndSetsTheContinueAndTakesItBack() throws {
        let server = DemoServer()
        func stop(_ id: String) -> LimitStop? {
            LimitStop(server.world.terminals["design-system"]?.first { $0.id == id }?.limitStop)
        }
        let model = "demo-design-system-claude-2", limit = "demo-design-system-claude"
        XCTAssertEqual(stop(model)?.switchTo?.label, "Sonnet")
        server.receive(Wire.continueWithModel(project: "design-system", id: model))
        XCTAssertNil(stop(model))
        XCTAssertTrue(server.world.terminals["design-system"]?.first { $0.id == model }?.responding == true)

        server.receive(Wire.continueAtReset(project: "design-system", id: limit))
        let continues = try XCTUnwrap(stop(limit)?.continues)
        XCTAssertEqual(continues.at, stop(limit)?.continueAt)
        server.receive(Wire.queuedRemove(id: "someone-elses"))
        XCTAssertNotNil(stop(limit)?.continues)
        server.receive(Wire.queuedRemove(id: continues.id))
        XCTAssertNil(stop(limit)?.continues)
        XCTAssertNotNil(stop(limit)?.continueAt)
    }
}
