import XCTest
@testable import LpmMobile

/// Prompts kept while a Mac was away (PROTOCOL.md, Queued prompts). Android's PromptOutboxTest.
@MainActor
final class PromptOutboxTests: XCTestCase {
    private let mac = UUID()
    private lazy var file = FileManager.default.temporaryDirectory.appending(path: "outbox-\(UUID()).json")

    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: file)
    }

    private func prompt(_ text: String, terminal: String = "term-1", tab: String = "tab-1") -> KeptPrompt {
        KeptPrompt(mac: mac, project: "shop", terminal: terminal, tab: tab, label: "Claude", agent: "claude", text: text)
    }

    func testAPromptOutlivesTheApp() {
        let first = PromptOutbox(file: file)
        first.add(prompt("ship it"))
        first.add(prompt("then test it"))
        first.remove(first.prompts[0].id)
        XCTAssertEqual(PromptOutbox(file: file).prompts.map(\.text), ["then test it"])
    }

    func testATabFindsItsPromptsAfterARestartGaveItAnotherTerminal() {
        let outbox = PromptOutbox(file: file)
        outbox.add(prompt("ship it"))
        outbox.add(prompt("elsewhere", terminal: "term-2", tab: "tab-2"))
        let found = outbox.prompts(on: mac, project: "shop", terminal: "term-9", tab: "tab-1")
        XCTAssertEqual(found.map(\.text), ["ship it"])
        XCTAssertTrue(outbox.prompts(on: UUID(), project: "shop", terminal: "term-1", tab: "tab-1").isEmpty)
    }

    func testAPromptThatStoppedWaitingGoesAgainOnlyWhenAskedTo() {
        let outbox = PromptOutbox(file: file)
        outbox.add(prompt("ship it"))
        let id = outbox.prompts[0].id
        outbox.fail(id, "Only an agent's tab holds prompts for later.")
        XCTAssertTrue(outbox.waiting.isEmpty)
        XCTAssertTrue(WaitingPrompt(outbox.prompts[0]).expired)
        outbox.retry(id)
        XCTAssertEqual(outbox.waiting.map(\.id), [id])
    }

    func testItWaitsAWeekAndIsForgottenAWeekAfterThat() {
        var old = prompt("ship it")
        old.queuedAt = Date(timeIntervalSinceNow: -KeptPrompt.lifetime - 60)
        XCTAssertTrue(old.overdue(at: Date()))
        XCTAssertFalse(prompt("now").overdue(at: Date()))
        let outbox = PromptOutbox(file: file)
        outbox.add(old)
        outbox.fail(old.id, "No answer")
        outbox.dropStale()
        XCTAssertEqual(outbox.prompts.count, 1)
        outbox.dropStale(now: Date(timeIntervalSinceNow: KeptPrompt.lifetime))
        XCTAssertTrue(outbox.prompts.isEmpty)
    }

    func testASweepAskedForDuringAnotherGoesRoundAgain() {
        let outbox = PromptOutbox(file: file)
        XCTAssertTrue(outbox.begin())
        XCTAssertFalse(outbox.begin())
        XCTAssertTrue(outbox.goAgain())
        XCTAssertFalse(outbox.goAgain())
        XCTAssertTrue(outbox.begin())
    }

    func testTheRequestNamesTheTabAndThePromptSoItGoesInOnce() throws {
        let kept = prompt("ship it")
        let frame = Wire.queuePrompt(kept, reqId: "r1")
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(frame.utf8)) as? [String: Any])
        XCTAssertEqual(object["t"] as? String, "queuePrompt")
        XCTAssertEqual(object["tabKey"] as? String, "tab-1")
        XCTAssertEqual(object["id"] as? String, kept.id.uuidString)
        XCTAssertEqual(object["reqId"] as? String, "r1")
        guard case let .queued(_, _, refused, reqId) = Wire.Inbound.parse(
            #"{"t":"queued","rev":1,"items":[],"ok":false,"error":"Gone","reqId":"r1"}"#) else {
            return XCTFail("not read as an answer")
        }
        XCTAssertEqual(refused?.error, "Gone")
        XCTAssertEqual(reqId, "r1")
    }

    func testAShellCommandWaitsTwoMinutesAndAKeptPromptAWeek() {
        XCTAssertEqual(WaitingPrompt(text: "npm test").lifetime, QueuedAction.lifetime)
        XCTAssertEqual(WaitingPrompt(prompt("ship it")).lifetime, KeptPrompt.lifetime)
    }
}
