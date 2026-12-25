import XCTest
@testable import LpmMobile

final class MemoryContinueTests: XCTestCase {
    private func tab(_ id: String, _ agents: [String], menu: Bool = false) -> LaunchpadTab {
        let options = agents.map { LaunchpadOption(id: "\(id):\($0)", label: $0, agent: $0) }
        return LaunchpadTab(id: id, label: id, options: options, primary: menu ? nil : options.first)
    }

    func testThePromptNamesTheSessionTheWayItsAgentReadsIt() {
        let session = MemorySession(["name": "checkout", "title": "Checkout", "path": "/m/checkout.md"])
        let rest = " checkout The work so far is saved in /m/checkout.md. "
            + "Read it, then continue from its Current state and newest timeline entry."
        XCTAssertEqual(MemoryContinue.prompt(agent: "claude", session: session), "/lpm-memory" + rest)
        XCTAssertEqual(MemoryContinue.prompt(agent: "codex", session: session), "$lpm-memory" + rest)
    }

    func testTheAgentLastContinuedInLeadsThenTheNewTabSheets() {
        let tabs = [tab("a", ["claude"]), tab("b", ["claude", "codex"])]
        func lead(_ last: MemoryContinuePicks.Pick?, newTab: String = "terminal") -> String? {
            MemoryContinue.lead(tabs, last: last, newTab: newTab)?.id
        }
        XCTAssertEqual(lead(nil), "a:claude")
        XCTAssertEqual(lead(nil, newTab: "b:codex"), "b:codex")
        XCTAssertEqual(lead(.init(id: "b:claude", agent: "claude"), newTab: "b:codex"), "b:claude")
        XCTAssertEqual(lead(.init(id: "gone", agent: "codex")), "b:codex")
        XCTAssertEqual(lead(.init(id: "gone", agent: "gone")), "a:claude")
    }

    func testAMenuAloneStillHasALeadAndNoAgentHasNone() {
        XCTAssertEqual(MemoryContinue.lead([tab("m", ["codex", "claude"], menu: true)], last: nil, newTab: "")?.id, "m:codex")
        XCTAssertNil(MemoryContinue.lead([], last: nil, newTab: "claude"))
    }

    func testEachProjectKeepsItsOwnPick() throws {
        let name = "MemoryContinueTests"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        MemoryContinuePicks(defaults).remember(LaunchpadOption(id: "codex", label: "Codex", agent: "codex"), project: "web")
        let kept = MemoryContinuePicks(defaults)
        XCTAssertEqual(kept.last("web"), .init(id: "codex", agent: "codex"))
        XCTAssertNil(kept.last("api"))
    }
}
