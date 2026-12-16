import XCTest
@testable import LpmMobile

final class AgentModeTests: XCTestCase {
    private func agent(_ id: String, models: [String] = ["", "opus"], modes: [String]? = ["", "plan", "acceptEdits"]) -> AgentOption {
        var o: [String: Any] = ["id": id, "models": models.map { ["value": $0] }]
        if let modes { o["modes"] = modes.map { ["value": $0] } }
        return AgentOption(o)
    }

    func testAPickKeepsItsModeWhileTheAgentOffersIt() {
        let pick = NewTabPick(agent: "claude", model: "opus", mode: "plan")
        XCTAssertEqual(pick.resolved(in: [agent("claude")]), pick)
        XCTAssertEqual(pick.choosing(model: "", effort: "", in: agent("claude")).mode, "plan")
        XCTAssertEqual(pick.choosing(model: "", effort: "", in: agent("gemini")).mode, "")
        XCTAssertEqual(pick.resolved(in: [agent("claude", modes: ["", "acceptEdits"])]).mode, "")
    }

    func testAMacThatPredatesModesLeavesThePickForOneThatHasThem() {
        XCTAssertTrue(agent("claude", modes: nil).modes.isEmpty)
        let pick = NewTabPick(agent: "claude", mode: "plan")
        XCTAssertEqual(pick.resolved(in: [agent("claude", modes: nil)]), pick)
    }

    func testAnAgentWithoutModelsKeepsItsMode() {
        let pick = NewTabPick(agent: "gemini", mode: "plan")
        XCTAssertEqual(pick.resolved(in: [agent("gemini", models: [])]), pick)
    }

    func testAPickSavedBeforeThereWereModesStillLoads() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "AgentModeTests"))
        defer { defaults.removePersistentDomain(forName: "AgentModeTests") }
        defaults.set(Data(#"{"agent":"claude","model":"opus","effort":"high"}"#.utf8), forKey: NewTabPick.defaultsKey)
        XCTAssertEqual(NewTabPick.load(defaults), NewTabPick(agent: "claude", model: "opus", effort: "high"))
        let pick = NewTabPick(agent: "claude", mode: "plan")
        pick.save(defaults)
        XCTAssertEqual(NewTabPick.load(defaults), pick)
    }

    func testALaunchSaysItsModeOnlyWhenOneWasPicked() {
        XCTAssertTrue(Wire.newTerminal(project: "p", launch: AgentLaunch(agent: "claude", mode: "plan")).contains(#""mode":"plan""#))
        XCTAssertFalse(Wire.newTerminal(project: "p", launch: AgentLaunch(agent: "claude")).contains("mode"))
    }

    @MainActor
    func testTheChatShowsTheModeOfTheNewestFrame() {
        let store = ConversationStore()
        let frame: ([String: Any]) -> ConversationUpdate = { extra in
            ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()]
                .merging(extra) { $1 })
        }
        store.apply(frame(["mode": ["value": "plan", "label": "Plan First",
                                    "choices": [["value": "default", "label": "Ask First"], ["value": "plan", "label": "Plan First"]]]]))
        let mode = store.list("t").mode
        XCTAssertEqual(mode?.now.label, "Plan First")
        XCTAssertEqual(mode?.choices.map(\.value), ["default", "plan"])
        XCTAssertEqual(mode?.choices.last, mode?.now)
        store.apply(frame([:]))
        XCTAssertNil(store.list("t").mode)
    }
}
