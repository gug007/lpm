import XCTest
@testable import LpmMobile

/// A permission prompt's yes and no answered with words for the agent
/// (PROTOCOL.md, Answering in words: `amends`), and a message sent from the reply
/// field while a question waits: the box it answers, or why it waits.
@MainActor
final class ConversationAskAmendTests: XCTestCase {
    private let terminal = "demo-storefront-claude"

    private func read(_ options: [[String: Any]], id: String = "0123456789abcdef") -> AgentDialogRead {
        AgentDialogRead(["project": "storefront", "terminalId": terminal, "key": "claude_code_\(terminal)", "ts": 42,
                         "dialog": ["id": id, "question": "Do you want to proceed?", "options": options]])
    }

    private var prompt: AgentDialogRead {
        read([["key": "1", "label": "Yes", "amends": true, "selected": true],
              ["key": "2", "label": "Yes, and don't ask again for git commands"],
              ["key": "3", "label": "No", "amends": true]])
    }

    // MARK: the note row

    func testAMacMarksTheAnswersTabAmends() {
        let options = prompt.dialog!.options
        XCTAssertEqual(options.map(\.amends), [true, false, true])
        XCTAssertFalse(options.contains(where: \.input))
        XCTAssertEqual(options.map(\.refuses), [false, false, true])
        XCTAssertTrue(AgentDialogOption(key: "1", label: "deny", description: "", typed: false).refuses)
        XCTAssertFalse(AgentDialogOption(key: "1", label: "Not now", description: "", typed: false).refuses)
        XCTAssertFalse(AgentDialogOption(key: "1", label: "Nothing", description: "", typed: false).refuses)
        XCTAssertTrue(AgentDialogOption(key: "1", label: "NO, thanks", description: "", typed: false).refuses)
        XCTAssertFalse(AgentDialogOption(key: "1", label: "Denying", description: "", typed: false).refuses)
    }

    func testTheNoteRowOffersTheYesAndTheNoInOrderOnlyOnAMacThatWritesThem() {
        let dialog = prompt.dialog!
        let boxes = dialog.amendBoxes(agent: "Claude")
        XCTAssertEqual(boxes.map(\.key), ["1", "3"])
        XCTAssertEqual(boxes.map(\.selected), [true, false], "a box stands where its answer does")
        XCTAssertEqual(boxes.map(\.label), ["Yes, and tell Claude what to do next",
                                            "No, and tell Claude what to do differently"])
        XCTAssertEqual(dialog.amendBoxes(agent: "Codex").map(\.label),
                       ["Yes, and tell Codex what to do next", "No, and tell Codex what to do differently"])
        for box in boxes {
            XCTAssertTrue(box.input && box.typed && box.amends)
            XCTAssertFalse(box.approves)
            XCTAssertEqual(box.text, "")
            XCTAssertEqual(box.description, "")
        }
        let plain = read([["key": "1", "label": "Yes"], ["key": "2", "label": "No"]]).dialog!
        XCTAssertTrue(plain.amendBoxes(agent: "Claude").isEmpty)

        let store = AgentDialogStore()
        XCTAssertFalse(store.amendAvailable)
        XCTAssertTrue(store.amendBoxes(dialog, agent: "Claude").isEmpty, "no Mac, no row")
    }

    func testADemoMacOffersTheNoteRow() async {
        let model = AppModel()
        model.enterDemo()
        let store = model.agentDialogs
        let end = Date().addingTimeInterval(5)
        while !store.amendAvailable, Date() < end { try? await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertTrue(store.amendAvailable)
        XCTAssertEqual(store.amendBoxes(prompt.dialog!, agent: "Claude").map(\.key), ["1", "3"])
    }

    func testWhatTheBannerAndTheFieldsSayForANote() {
        let boxes = prompt.dialog!.amendBoxes(agent: "Claude")
        let yes = AskAnswerTarget(read: prompt, option: boxes[0], agent: "Claude")
        XCTAssertEqual(yes.label, "What to do next")
        XCTAssertEqual(yes.placeholder, "Tell Claude what to do next…")
        XCTAssertFalse(yes.plan, "no Approve with this feedback")
        let no = AskAnswerTarget(read: prompt, option: boxes[1], agent: "Claude")
        XCTAssertEqual(no.label, "What to do instead")
        XCTAssertEqual(no.placeholder, "Tell Claude what to do instead…")
        XCTAssertFalse(no.plan)
        XCTAssertEqual(AskAnswerTarget(read: prompt, option: boxes[1], agent: "").placeholder,
                       "Tell the agent what to do instead…")
        XCTAssertNil(no.prefill(draft: ""))

        XCTAssertEqual(boxes[0].answerWhat, "What to do next")
        XCTAssertEqual(AgentAskInput.prompt(boxes[0], agent: "Claude"), "Tell Claude what to do next")
        XCTAssertEqual(AgentAskInput.prompt(boxes[1], agent: "Claude"), "Tell Claude what to do instead")
        var own = AgentDialogOption(key: "2", label: "Type something", description: "", typed: true, input: true)
        XCTAssertEqual(AgentAskInput.prompt(own, agent: "Claude"), "Type your own answer")
        own.checked = false
        XCTAssertEqual(AgentAskInput.prompt(own, agent: "Claude"), "Add your own choice")
        let plan = AgentDialogOption(key: "4", label: "Tell Claude what to change", description: "", typed: true,
                                     input: true, approves: true)
        XCTAssertEqual(AgentAskInput.prompt(plan, agent: "Claude"), "Tell Claude what to change")
        XCTAssertEqual(plan.answerWhat, "What to change")
    }

    func testANoteIsWrittenInTheMessageBoxAndSentAsAnInputNamingItsAnswer() throws {
        let answers = AskAnswerStore()
        answers.composerAppeared(terminal)
        let no = prompt.dialog!.amendBoxes(agent: "Claude")[1]
        XCTAssertTrue(answers.start(no, of: prompt, agent: "Claude"))
        XCTAssertEqual(answers.targets[terminal]?.label, "What to do instead")
        XCTAssertEqual(answers.writing(prompt.dialog!, in: terminal), "3")

        let sent = Wire.writeAgentDialog(prompt, option: no.key, text: "Use rebase instead", approve: false,
                                         reqId: "r1")
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sent.utf8)) as? [String: Any])
        XCTAssertEqual(o["t"] as? String, "answerAgent")
        XCTAssertEqual(o["action"] as? String, "input")
        XCTAssertEqual(o["option"] as? String, "3")
        XCTAssertEqual(o["text"] as? String, "Use rebase instead")
        XCTAssertEqual(o["dialog"] as? String, "0123456789abcdef")
        XCTAssertNil(o["approve"])
    }

    // MARK: a reply while the question waits

    func testAReplyAnswersTheHighlightedTextBoxElseTheFirst() {
        let city = read([["key": "1", "label": "Berlin"],
                         ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""],
                         ["key": "3", "label": "Tell Claude what to change", "typed": true, "input": true,
                          "text": "", "approves": true],
                         ["key": "4", "label": "Chat about this", "typed": true, "chat": true]])
        guard case .answer(let first) = AskReply(city, agent: "Claude", writes: true) else {
            return XCTFail("a question with a text box takes the message as its answer")
        }
        XCTAssertEqual(first.option.key, "2")
        XCTAssertEqual(first.agent, "Claude")
        XCTAssertEqual(first.dialogId, "0123456789abcdef")
        XCTAssertEqual(first.terminal, terminal)

        let ringed = read([["key": "1", "label": "Berlin", "selected": false],
                           ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""],
                           ["key": "3", "label": "Tell Claude what to change", "typed": true, "input": true,
                            "text": "", "approves": true, "selected": true]])
        guard case .answer(let highlighted) = AskReply(ringed, agent: "Claude", writes: true) else {
            return XCTFail("the highlighted box")
        }
        XCTAssertEqual(highlighted.option.key, "3")
        XCTAssertEqual(AskReply(ringed, agent: "Claude", writes: false), .prompt, "a Mac that writes no answers")
    }

    func testAReplyWaitsOnAQuestionWithNoTextBox() {
        XCTAssertEqual(AskReply(prompt, agent: "Claude", writes: true), .wait, "the yes and no amend, but aren't boxes")
        XCTAssertEqual(AskReply(prompt, agent: "Claude", writes: false), .prompt)
        XCTAssertEqual(AskReply.waitTitle, "Answer the question first")
        XCTAssertEqual(AskReply.waitDetail, "The agent is waiting for an answer, and Enter would pick the "
                       + "highlighted one. Your message is still here.")
    }

    func testAReplyIsAPromptWhenNoQuestionIsKnown() {
        XCTAssertEqual(AskReply(nil, agent: "Claude", writes: true), .prompt)
        let none = AgentDialogRead(["project": "storefront", "terminalId": terminal, "key": "claude_code_\(terminal)",
                                    "ts": 42, "dialog": NSNull()])
        XCTAssertEqual(AskReply(none, agent: "Claude", writes: true), .prompt)
    }

    func testAReplyAnswersTheQuestionTheStoreLastRead() {
        let store = AgentDialogStore()
        let key = "claude_code_\(terminal)"
        XCTAssertEqual(AskReply(store.read(terminal: terminal, key: key), agent: "Claude", writes: true), .prompt)
        store.apply(prompt)
        XCTAssertEqual(AskReply(store.read(terminal: terminal, key: key), agent: "Claude", writes: true), .wait)
        XCTAssertEqual(AskReply(store.read(terminal: terminal, key: "codex_\(terminal)"), agent: "Claude",
                                writes: true), .prompt, "another report waits there")
    }

    func testAReplyGoesByAReadOnlyOfTheWaitReportedNow() {
        let key = "claude_code_\(terminal)"
        func entries(_ ts: Int, key: String? = nil) -> [StatusEntry] {
            [StatusEntry(["key": "codex_t2", "value": "Running", "timestamp": 42, "paneID": "t2"]),
             StatusEntry(["key": key ?? "claude_code_\(terminal)", "value": "Waiting", "timestamp": ts,
                          "paneID": terminal])]
        }
        XCTAssertTrue(prompt.stands(in: entries(42)))
        XCTAssertFalse(prompt.stands(in: entries(57)), "a later wait in the same tab, the read's answered there")
        XCTAssertFalse(prompt.stands(in: entries(42, key: "\(key)-other")))
        XCTAssertFalse(prompt.stands(in: []))
    }

    func testTheDemoTakesAReplyAsItsQuestionsOwnAnswer() async throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        server.demoSetAgentStatus(project: "storefront", entries: [
            ["key": "claude_code_\(terminal)", "value": "Waiting", "priority": 30, "timestamp": 42,
             "paneID": terminal],
        ])
        server.receive(Wire.json(["t": "agentDialog", "project": "storefront", "terminalId": terminal]))
        let shown = AgentDialogRead(try XCTUnwrap(replies.last { $0["t"] as? String == "agentDialog" }))
        guard case .answer(let target) = AskReply(shown, agent: "Claude", writes: true) else {
            return XCTFail("the cart badge question has a text box")
        }
        XCTAssertEqual(target.option.key, "3")
        server.receive(Wire.writeAgentDialog(target.read, option: target.option.key, text: "Make it a pill",
                                             approve: false, reqId: "w1"))
        let end = Date().addingTimeInterval(3)
        while !replies.contains(where: { $0["reqId"] as? String == "w1" }), Date() < end {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        let answer = replies.last { $0["reqId"] as? String == "w1" }
        XCTAssertEqual(answer?["ok"] as? Bool, true)
        XCTAssertTrue(server.world.answeredDialogs.contains(terminal))
    }
}
