import XCTest
@testable import LpmMobile

/// Answers written in the ask card (PROTOCOL.md, Answering in words): the text
/// boxes and "Chat about this" a Mac marks, the frame that writes an answer, the
/// store that sends it only to a Mac that takes it, and Demo Mode's answer.
final class ConversationAskInputTests: XCTestCase {
    private let terminal = "demo-storefront-claude"

    private func dialog(_ options: [[String: Any]], _ extra: [String: Any] = [:]) -> AgentDialog {
        var o: [String: Any] = ["id": "0123456789abcdef", "question": "Which city first?", "options": options]
        o.merge(extra) { $1 }
        return AgentDialog(o)!
    }

    func testAMacMarksItsTextBoxesAndChat() {
        let city = dialog([["key": "1", "label": "Berlin", "typed": false],
                           ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": "Lisbon"],
                           ["key": "3", "label": "Chat about this", "typed": true, "chat": true]])
        let box = city.options[1]
        XCTAssertTrue(box.input)
        XCTAssertEqual(box.text, "Lisbon")
        XCTAssertFalse(box.approves)
        XCTAssertTrue(city.options[2].chat)
        XCTAssertFalse(city.options[0].input || city.options[0].chat)
        XCTAssertNil(city.options[0].text)
        XCTAssertEqual(ConversationAsk.optionText(box).label, "Something else")

        let plan = dialog([["key": "1", "label": "Yes"],
                           ["key": "2", "label": "Tell Claude what to change", "typed": true, "input": true,
                            "text": "", "approves": true]])
        XCTAssertTrue(plan.options[1].approves)
        XCTAssertEqual(plan.options[1].text, "")
    }

    func testAnOlderMacsTypedOptionIsNeitherABoxNorChat() {
        let older = dialog([["key": "1", "label": "Red", "checked": false],
                            ["key": "2", "label": "Type something", "typed": true, "checked": false]])
        let typed = older.options[1]
        XCTAssertFalse(typed.input || typed.chat || typed.approves)
        XCTAssertFalse(typed.boxed)
        XCTAssertTrue(older.ends(typed))
        XCTAssertFalse(older.ends(older.options[0]))
    }

    func testATextBoxInAPickManyQuestionOrAFormLeavesItOpenAndChatEndsIt() {
        let colors = dialog([["key": "1", "label": "Red", "checked": true],
                             ["key": "2", "label": "Type something", "typed": true, "input": true, "text": "",
                              "checked": false],
                             ["key": "3", "label": "Chat about this", "typed": true, "chat": true]],
                            ["submit": ["key": "\t", "label": "Submit"]])
        XCTAssertTrue(colors.options[1].boxed)
        XCTAssertFalse(colors.ends(colors.options[1]))
        XCTAssertTrue(colors.ends(colors.options[2]))

        let tabs: [[String: Any]] = [["label": "City", "done": false, "current": true],
                                     ["label": "Submit", "done": true, "current": false]]
        let form = dialog([["key": "1", "label": "Berlin"],
                           ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""],
                           ["key": "3", "label": "Chat about this", "typed": true, "chat": true]], ["tabs": tabs])
        XCTAssertFalse(form.ends(form.options[1]))
        XCTAssertTrue(form.ends(form.options[2]))

        let plain = dialog([["key": "1", "label": "Berlin"],
                            ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""]])
        XCTAssertTrue(plain.ends(plain.options[1]))
    }

    private func frame(_ text: String, approve: Bool) -> [String: Any] {
        let read = AgentDialogRead(["project": "web", "terminalId": "t1", "key": "claude_code_t1", "ts": 42,
                                    "dialog": ["id": "0123456789abcdef", "options": [["key": "1"], ["key": "3"]]]])
        let sent = Wire.writeAgentDialog(read, option: "3", text: text, approve: approve, reqId: "r1")
        return try! JSONSerialization.jsonObject(with: Data(sent.utf8)) as! [String: Any]
    }

    func testAWrittenAnswerNamesItsBoxTheReportAndTheDialog() {
        let o = frame("Say hi", approve: false)
        XCTAssertEqual(o["t"] as? String, "answerAgent")
        XCTAssertEqual(o["action"] as? String, "input")
        XCTAssertEqual(o["option"] as? String, "3")
        XCTAssertEqual(o["text"] as? String, "Say hi")
        XCTAssertEqual(o["project"] as? String, "web")
        XCTAssertEqual(o["terminalId"] as? String, "t1")
        XCTAssertEqual(o["key"] as? String, "claude_code_t1")
        XCTAssertEqual(o["ts"] as? Int, 42)
        XCTAssertEqual(o["dialog"] as? String, "0123456789abcdef")
        XCTAssertEqual(o["reqId"] as? String, "r1")
        XCTAssertNil(o["approve"])
        XCTAssertEqual(frame("Say hi", approve: true)["approve"] as? Bool, true)
    }

    func testTheFieldSendsTextOrClearsAPickManyBoxThatHeldSome() {
        let box = AgentDialogOption(key: "2", label: "Type something.", description: "", typed: true, input: true,
                                    text: "")
        XCTAssertFalse(AgentAskInput.ready("  ", in: box))
        XCTAssertTrue(AgentAskInput.ready("Lisbon", in: box))
        var held = box
        held.checked = true
        held.text = "Lisbon"
        XCTAssertTrue(AgentAskInput.ready("", in: held))
        held.text = ""
        XCTAssertFalse(AgentAskInput.ready("", in: held))
    }

    // MARK: the store

    @MainActor
    private func waitUntil(_ condition: @MainActor () -> Bool, seconds: Double = 5) async {
        let end = Date().addingTimeInterval(seconds)
        while !condition(), Date() < end {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
    }

    @MainActor
    func testTheStoreWritesOnlyOnceTheMacTakesWrittenAnswers() async {
        let model = AppModel()
        model.enterDemo()
        let store = model.agentDialogs
        let read = AgentDialogRead(["project": "storefront", "terminalId": terminal, "key": "claude_code_\(terminal)",
                                    "ts": 1, "dialog": ["id": "demo-cart-badge",
                                                        "options": [["key": "1", "label": "Yes"],
                                                                    ["key": "3", "label": "Type something.",
                                                                     "typed": true, "input": true, "text": ""]]]])
        let box = read.dialog!.options[1]
        XCTAssertFalse(store.inputAvailable)
        store.write(box, text: "Lisbon", approve: false, of: read) {}
        XCTAssertNil(store.picking[terminal])

        await waitUntil { store.inputAvailable }
        XCTAssertTrue(store.inputAvailable)
        store.write(read.dialog!.options[0], text: "Lisbon", approve: false, of: read) {}
        XCTAssertNil(store.picking[terminal], "only a text box takes text")
        store.write(box, text: "  ", approve: false, of: read) {}
        XCTAssertNil(store.picking[terminal], "an empty answer outside a pick-many question")

        var taken = false
        store.write(box, text: "Lisbon", approve: false, of: read) { taken = true }
        XCTAssertEqual(store.picking[terminal], "3")
        await waitUntil { store.picking[terminal] == nil }
        XCTAssertEqual(store.errors[terminal], "This prompt was already answered.")
        XCTAssertFalse(taken)
    }

    // MARK: Demo Mode

    private func demo() -> (DemoServer, () -> [String: Any]?) {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        server.demoSetAgentStatus(project: "storefront", entries: [
            ["key": "claude_code_\(terminal)", "value": "Waiting", "priority": 30, "timestamp": 42,
             "paneID": terminal],
        ])
        return (server, { replies.last { $0["t"] as? String == "answerAgent" || $0["t"] as? String == "agentDialog" } })
    }

    private func send(_ server: DemoServer, _ o: [String: Any]) {
        server.receive(Wire.json(o))
    }

    private func input(_ extra: [String: Any]) -> [String: Any] {
        var o: [String: Any] = ["t": "answerAgent", "project": "storefront", "terminalId": terminal,
                                "key": "claude_code_\(terminal)", "ts": 42, "action": "input", "option": "3",
                                "dialog": "demo-cart-badge", "text": "Make it a pill", "reqId": "w1"]
        o.merge(extra) { $1 }
        return o
    }

    private func reply(_ last: () -> [String: Any]?, to reqId: String) async -> [String: Any]? {
        let end = Date().addingTimeInterval(3)
        while Date() < end {
            if let o = last(), o["reqId"] as? String == reqId { return o }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        return nil
    }

    @MainActor
    func testTheDemoQuestionsOwnAnswerIsATextBox() {
        let (server, last) = demo()
        send(server, ["t": "agentDialog", "project": "storefront", "terminalId": terminal])
        let dialog = AgentDialog(last()?["dialog"] as? [String: Any])
        let box = dialog?.options.first { $0.label == "Type something." }
        XCTAssertEqual(box?.input, true)
        XCTAssertEqual(box?.text, "")
        XCTAssertEqual(box?.typed, true)
        XCTAssertEqual(dialog?.options.filter(\.input).count, 1)
    }

    @MainActor
    func testTheDemoRefusesWhatARealMacRefuses() async {
        let (server, last) = demo()
        send(server, input(["option": "1", "reqId": "a"]))
        let plain = await reply(last, to: "a")
        XCTAssertEqual(plain?["error"] as? String, "That choice takes no text.")
        send(server, input(["approve": true, "reqId": "b"]))
        let approving = await reply(last, to: "b")
        XCTAssertEqual(approving?["error"] as? String, "That answer can't approve anything.")
        send(server, input(["text": " \n ", "reqId": "c"]))
        let empty = await reply(last, to: "c")
        XCTAssertEqual(empty?["error"] as? String, "Write an answer first.")
        send(server, input(["dialog": "0123456789abcdef", "reqId": "d"]))
        let changed = await reply(last, to: "d")
        XCTAssertEqual(changed?["error"] as? String, "The question changed. Check it again before answering.")
        XCTAssertFalse(server.world.answeredDialogs.contains(terminal))
    }

    @MainActor
    func testTheDemoTakesAWrittenAnswerAndClaudeGoesOn() async {
        let (server, last) = demo()
        send(server, input([:]))
        let answer = await reply(last, to: "w1")
        XCTAssertEqual(answer?["ok"] as? Bool, true)
        XCTAssertNil(answer?["error"])
        XCTAssertTrue(server.world.answeredDialogs.contains(terminal))
        let status = server.world.projects.first { $0.name == "storefront" }?.status.first { $0.paneID == terminal }
        XCTAssertEqual(status?.value, "Running")
        send(server, input(["reqId": "again"]))
        let again = await reply(last, to: "again")
        XCTAssertEqual(again?["error"] as? String, "This prompt was already answered.")
    }
}
