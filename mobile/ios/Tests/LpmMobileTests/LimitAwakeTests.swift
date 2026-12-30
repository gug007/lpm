import XCTest
@testable import LpmMobile

/// Whether the Mac is awake for what continues at a limit's reset, and Keep awake started
/// for it.
@MainActor
final class LimitAwakeTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private var at: Date { now.addingTimeInterval(3 * 3600) }

    private func state(_ mode: String, power: String = "awake", supported: Bool = true,
                       endsIn: Int? = nil) throws -> MacKeepAwake {
        var o: [String: Any] = ["mode": mode, "active": mode != "off", "power": power, "supported": supported]
        if let endsIn { o["endsIn"] = endsIn }
        return try XCTUnwrap(MacKeepAwake(o))
    }

    func testKeepAwakeIsOfferedUntilItCoversTheReset() throws {
        func need(_ s: MacKeepAwake, endsAt: Date? = nil, at: Date? = nil) -> LimitAwake.Need? {
            LimitAwake.need(s, endsAt: endsAt, at: at ?? self.at, now: now)
        }
        XCTAssertEqual(need(try state("off")), .hold)
        XCTAssertEqual(need(try state("agents")), .hold)
        XCTAssertEqual(need(try state("timed"), endsAt: at.addingTimeInterval(-60)), .hold)
        XCTAssertNil(need(try state("timed"), endsAt: at))
        XCTAssertNil(need(try state("always")))
        XCTAssertEqual(need(try state("always", power: "battery")), .stopped)
        XCTAssertNil(need(try state("off"), at: now.addingTimeInterval(20 * 60)))
        XCTAssertEqual(need(try state("off", supported: false)), .say)
        XCTAssertEqual(need(try state("off"), at: now.addingTimeInterval(6 * 86_400)), .say)
        XCTAssertEqual(LimitAwake.minutes(until: at, now: now), 185)
        XCTAssertTrue(LimitAwake.heldWords("your Mac").hasPrefix("Your Mac stays awake until then."))
    }

    func testCancelingPutsKeepAwakeBackUnlessItIsStillNeeded() throws {
        let store = KeepAwakeStore(), now = Date()
        let at = now.addingTimeInterval(3 * 3600)
        store.apply(try state("agents"))
        store.hold("a", until: at, now: now)
        store.hold("b", until: at, now: now)
        XCTAssertEqual(store.held["a"]?.mode, .agents)
        store.release("a", waiting: [at.timeIntervalSince1970 * 1000], now: now)
        XCTAssertNil(store.held["a"])
        XCTAssertNotNil(store.held["b"])
    }
}
