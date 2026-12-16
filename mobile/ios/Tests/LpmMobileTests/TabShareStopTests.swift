import XCTest
@testable import LpmMobile

/// Stop Sharing is done only once the Mac says so, however the link behaves meanwhile.
@MainActor
final class TabShareStopTests: XCTestCase {
    private let model = AppModel()
    private var store: TabShareStore { model.tabShares }

    private func share(_ id: String = "s1") throws -> TabShare {
        try XCTUnwrap(TabShare(["id": id, "terminalId": "t1", "label": "claude", "link": "https://x/#a"]))
    }

    func testAStopHoldsUntilTheMacNoLongerListsTheShare() throws {
        let share = try share()
        store.apply([share])
        store.stop(share)
        XCTAssertEqual(store.stopping, share)
        // Someone typing or joining meanwhile sends the list again.
        store.apply([share])
        XCTAssertNotNil(store.stopping)
        store.changed(shares: [], error: nil)
        XCTAssertNil(store.stopping)
        XCTAssertNil(store.share(for: "t1"))
    }

    func testADroppedLinkKeepsTheStop() throws {
        let share = try share()
        store.apply([share])
        store.stop(share)
        store.handleConnectionReset()
        XCTAssertEqual(store.stopping, share)
        XCTAssertNotNil(store.share(for: "t1"))
    }

    func testARefusedStopCanBeTappedAgain() throws {
        let share = try share()
        store.apply([share])
        store.stop(share)
        store.changed(shares: nil, error: "No.")
        XCTAssertNil(store.stopping)
        XCTAssertEqual(store.error, "No.")
        XCTAssertNotNil(store.share(for: "t1"))
    }

    func testAStopTappedOffTheLinkGoesOutOnReconnect() async throws {
        model.enterDemo()
        defer { model.exitDemo() }
        try await until("the demo connects") { self.model.link.isReady && self.store.available }
        let tab = "demo-storefront-claude"
        model.client?.sendShareRequest(Wire.shareTab(project: "storefront", id: tab, label: "claude"))
        try await until("the tab is shared") { self.store.share(for: tab) != nil }

        let ready = model.connection
        model.connection = .failed("offline")
        store.stop(try XCTUnwrap(store.share(for: tab)))
        try await Task.sleep(for: .seconds(1))
        XCTAssertNotNil(store.share(for: tab), "nothing was sent, so the tab is still shared")
        XCTAssertNotNil(store.stopping)

        model.connection = ready
        store.noteReady(features: [LpmClient.tabShareFeature])
        try await until("sharing stops") { self.store.share(for: tab) == nil }
        XCTAssertNil(store.stopping)
    }

    private func until(_ what: String, _ done: () -> Bool) async throws {
        for _ in 0..<100 {
            if done() { return }
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTFail("Timed out before \(what)")
    }
}
