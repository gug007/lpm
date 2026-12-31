import XCTest
@testable import LpmMobile

@MainActor
final class ChatModelTests: XCTestCase {
    private func reply(_ verb: String, _ model: String) -> ChatModel? {
        let raw = #"{"t":"\#(verb)","ok":true,"reqId":"r","model":\#(model)}"#
        guard case .chatModel(_, let read, _) = Wire.Inbound.parse(raw) else { return nil }
        return read
    }

    func testReadsWhatRunsWithWhatTheMenuLists() {
        let read = reply("chatModel", #"""
        {"cli":"claude","model":"fable","label":"Fable 5.2","effort":"high","effortLabel":"High",
         "models":[{"value":"fable","label":"Fable 5.2"}],"more":[{"value":"haiku","label":"Haiku"}],
         "efforts":[{"value":"high","label":"High"}]}
        """#)
        XCTAssertEqual(read?.summary, "Fable 5.2 · High")
        XCTAssertEqual(read?.models.map(\.value), ["fable"])
        XCTAssertEqual(read?.more.map(\.label), ["Haiku"])
        XCTAssertEqual(reply("setChatModel", #"{"cli":"codex"}"#)?.summary, "Not reported yet")
        XCTAssertNil(reply("chatModel", "{}"))
    }

    func testOnlyCodexWaitsForItsTurnToEnd() throws {
        let claude = try XCTUnwrap(ChatModel(["cli": "claude"])), codex = try XCTUnwrap(ChatModel(["cli": "codex"]))
        XCTAssertTrue(claude.canSwitch(while: .working))
        XCTAssertFalse(codex.canSwitch(while: .working))
        XCTAssertTrue(codex.canSwitch(while: .done))
        XCTAssertFalse(claude.canSwitch(while: .needsYou))
        XCTAssertFalse(codex.canSwitch(while: .needsYou))
    }

    func testASwitchShowsWhatTheMacSaysAfter() async throws {
        let models = ChatModels()
        let opus = try XCTUnwrap(ChatModel(["cli": "claude", "model": "opus"]))
        let done = await models.pick("t1") { models.requests.deliver(reqId: $0, opus, error: nil) }
        XCTAssertNil(done)
        XCTAssertEqual(models.known["t1"], opus)
        let refused = await models.pick("t1") { models.requests.deliver(reqId: $0, nil, error: "Answer it first.") }
        XCTAssertEqual(refused, "Answer it first.")
        XCTAssertEqual(models.known["t1"], opus)
        XCTAssertTrue(models.switching.isEmpty)
        await models.look("t1") { models.requests.deliver(reqId: $0, nil, error: "") }
        XCTAssertEqual(models.known["t1"], opus, "the Mac couldn't tell")
        await models.look("t1") { models.requests.deliver(reqId: $0, nil, error: "The agent isn't running in this tab.") }
        XCTAssertNil(models.known["t1"])
    }
}
