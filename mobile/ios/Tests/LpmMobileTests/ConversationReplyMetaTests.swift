import XCTest
@testable import LpmMobile

/// The desktop's conversation/replyMeta.test.ts, and the context meter's reading as
/// the frames carry it.
final class ConversationReplyMetaTests: XCTestCase {
    private func turn(_ fields: [String: Any]) -> ConversationTurnStats { ConversationTurnStats(fields) }

    func testSaysTheModelLevelTokensCostAndTime() {
        let tokens: [String: Any] = [
            "inputTokens": 1_201_000, "cachedInputTokens": 1_200_000, "cacheReadInputTokens": 1_200_000,
            "outputTokens": 18_400, "totalTokens": 1_219_400,
        ]
        let meta = ConversationReplyMeta(turn: turn(["model": "claude-fable-5-2", "effort": "high", "tokens": tokens]),
                                         at: Date(timeIntervalSince1970: 1_800_000_000))
        let parts = meta.parts(provider: "claude")
        XCTAssertEqual(parts.count, 5)
        XCTAssertEqual(Array(parts.prefix(3)), ["Fable 5.2", "High", "18k tokens"])
        XCTAssertNotNil(parts[3].range(of: #"^\$\d+\.\d\d$"#, options: .regularExpression))
        XCTAssertEqual(parts[4], Date(timeIntervalSince1970: 1_800_000_000).formatted(date: .omitted, time: .shortened))
    }

    func testNamesAnyMakersModelOpenCodeRunsWithNoCost() {
        func parts(_ model: String) -> [String] {
            ConversationReplyMeta(turn: turn(["model": model, "effort": "high", "tokens": ["outputTokens": 18_400]]), at: nil)
                .parts(provider: "opencode")
        }
        XCTAssertEqual(parts("claude-fable-5-2"), ["Fable 5.2", "High", "18k tokens"])
        XCTAssertEqual(parts("big-pickle"), ["big-pickle", "High", "18k tokens"])
    }

    func testLeavesOutWhatTheTurnDoesntSay() {
        XCTAssertEqual(ConversationReplyMeta(turn: turn([:]), at: nil).parts(provider: "codex"), [])
        XCTAssertEqual(ConversationReplyMeta(turn: turn(["model": "gpt-6-astra"]), at: nil).parts(provider: "codex"),
                       ["gpt-6-astra"])
        XCTAssertNil(ConversationReplyMeta(prompt: nil, reply: [ConversationItem(["id": "t", "kind": "text", "text": "t"])!]))
    }

    func testNamesModelsAndLevelsAsTheMacsMenusDo() {
        let options = [AgentOption(["id": "codex", "label": "Codex", "models": [
            ["value": "gpt-6.1-sol", "label": "GPT-6.1 Sol", "efforts": [["value": "xhigh", "label": "Extra High"]]],
        ]])]
        let meta = ConversationReplyMeta(turn: turn(["model": "gpt-6.1-sol", "effort": "xhigh"]), at: nil)
        XCTAssertEqual(meta.parts(provider: "codex", options: options), ["GPT-6.1 Sol", "Extra High"])
        XCTAssertEqual(ConversationReplyMeta(turn: turn(["model": "claude-opus-5-5", "effort": "xhigh"]), at: nil)
            .parts(provider: "claude"), ["Opus 5.5", "Extra High"])
        XCTAssertEqual(claudeModelName("claude-haiku-4-5-20251001"), "Haiku 4.5")
        XCTAssertEqual(claudeModelValue("claude-fable-5-2"), "fable")
        XCTAssertEqual(claudeModelValue("claude-mythos-5-2"), "mythos")
        XCTAssertEqual(claudeModelName("claude-mythos-5-2[1m]"), "Mythos 5.2")
        XCTAssertEqual(claudeModelName("anthropic.claude-v2"), "")
    }

    func testCountsTokensShort() {
        XCTAssertEqual(tokenCount(950), "950")
        XCTAssertEqual(tokenCount(1840), "1.8k")
        XCTAssertEqual(tokenCount(61_234), "61k")
        XCTAssertEqual(tokenCount(1_200_000), "1.2M")
        XCTAssertEqual(formatCost(0.004), "<$0.01")
        XCTAssertEqual(formatCost(0.421), "$0.42")
    }

    @MainActor
    func testKeepsTheLastContextReadingAFrameGave() {
        let usage = ConversationUsage(["used": 61_234, "window": 200_000, "left": 70, "cost": 0.42])
        XCTAssertEqual(usage, ConversationUsage(used: 61_234, window: 200_000, left: 70, cost: 0.42))
        XCTAssertEqual(usage?.tokens, "61k of 200k tokens")
        XCTAssertEqual(usage?.isLow, false)
        XCTAssertEqual(ConversationUsage(used: 170_000, window: 200_000, left: 15).isLow, true)

        let store = ConversationStore()
        let item: [String: Any] = ["id": "t/0", "kind": "text", "text": "hi"]
        store.apply(ConversationUpdate(["id": "t", "ok": true, "reset": true, "items": [item],
                                        "usage": ["used": 61_234, "window": 200_000, "left": 70]]))
        XCTAssertEqual(store.list("t").usage?.left, 70)
        store.apply(ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()]))
        XCTAssertEqual(store.list("t").usage?.left, 70)
        store.apply(ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]](),
                                        "usage": ["used": 90_000, "window": 200_000, "left": 55]]))
        XCTAssertEqual(store.list("t").usage?.left, 55)
        XCTAssertEqual(store.list("t").items.count, 1)
    }
}
