import XCTest
@testable import LpmMobile

/// How answers go from the card to the Mac one after another: back to their own question of a
/// form, an own choice before its Submit, and what a new report and Cancel leave behind.
@MainActor
final class AgentDialogSendingTests: XCTestCase {
    private let tabs = ["Color", "Size", "Submit"]

    private func read(_ id: String, _ question: String = "Which color?", tab: Int? = nil, own: String? = nil,
                      ts: Int = 7) -> AgentDialogRead {
        var box: [String: Any] = ["key": "2", "label": "Type something", "typed": true, "input": true, "text": own ?? ""]
        if tab == nil { box["checked"] = own != nil }
        var dialog: [String: Any] = ["id": id, "question": question,
                                     "options": [["key": "1", "label": "Red"], box]]
        if let tab {
            dialog["tabs"] = tabs.enumerated().map { ["label": $1, "done": false, "current": $0 == tab] as [String: Any] }
        } else {
            dialog["submit"] = ["key": "\t", "label": "Submit"]
        }
        return AgentDialogRead(["project": "shop", "terminalId": "t", "key": "k", "ts": ts, "dialog": dialog])
    }

    private func demo() async -> AppModel {
        let model = AppModel()
        model.enterDemo()
        let end = Date().addingTimeInterval(5)
        while !model.agentDialogs.inputAvailable, Date() < end { try? await Task.sleep(for: .milliseconds(50)) }
        XCTAssertTrue(model.agentDialogs.inputAvailable && model.agentDialogs.formAvailable)
        return model
    }

    /// The Mac took what's on its way.
    private func taken(_ store: AgentDialogStore) {
        guard let reqId = store.sent.keys.first else { return XCTFail("nothing is on its way") }
        XCTAssertEqual(store.sent.count, 1)
        XCTAssertTrue(store.applyAnswer(reqId: reqId, error: nil))
    }

    func testAnAnswerGoesBackToItsOwnQuestionOfTheForm() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0), size = read("size", "Which size?", tab: 1)
        store.answers.composerAppeared("t")
        store.apply(color)
        XCTAssertTrue(store.answers.start(color.dialog!.options[1], of: color, agent: "Claude"))
        store.apply(size)
        var done = false
        store.answer(store.answers.targets["t"]!, text: "A warm green", approve: false, done: { done = true },
                     failed: { XCTFail($0) })
        XCTAssertNil(store.picking["t"], "nothing is written into the question on screen")
        XCTAssertTrue(store.acting.contains("t"))
        taken(store)
        store.apply(size)
        XCTAssertNil(store.picking["t"], "the form hasn't turned yet")
        store.apply(color)
        XCTAssertEqual(store.picking["t"], "2")
        taken(store)
        XCTAssertTrue(done)
        XCTAssertNil(store.answers.targets["t"])
    }

    func testAnAnswerWhoseQuestionLeftGoesNowhere() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0)
        store.answers.composerAppeared("t")
        store.apply(color)
        XCTAssertTrue(store.answers.start(color.dialog!.options[1], of: color, agent: "Claude"))
        let target = store.answers.targets["t"]!
        store.apply(read("size", "Which size?", tab: 1))
        var told: [String] = []
        store.answer(target, text: "A warm green", approve: false, done: { XCTFail("not sent") },
                     failed: { told.append($0) })
        taken(store)
        store.apply(read("run", "Do you want to proceed?"))
        XCTAssertEqual(told, [AskAnswerStore.changed])
        XCTAssertNil(store.picking["t"])
        XCTAssertFalse(store.acting.contains("t"))
    }

    func testAnOwnChoiceWrittenGoesInBeforeSubmit() async throws {
        let model = await demo(), store = model.agentDialogs
        let asked = read("a")
        store.apply(asked)
        var done = false
        store.pick(try XCTUnwrap(asked.dialog?.submit), of: asked,
                   adding: AskWords(option: asked.dialog!.options[1], text: "Blog", done: { done = true }))
        XCTAssertEqual(store.picking["t"], "2", "the words first")
        taken(store)
        XCTAssertTrue(done)
        store.apply(read("b", own: "Blog"))
        XCTAssertEqual(store.picking["t"], "\t", "then Submit")
        taken(store)
        XCTAssertNil(store.errors["t"])
    }

    func testTheSameQuestionAskedAgainIsANewOne() async {
        let model = await demo(), store = model.agentDialogs
        let first = read("again", tab: 0), second = read("again", tab: 0, ts: 8)
        store.apply(first)
        store.pick(first.dialog!.options[0], of: first)
        taken(store)
        XCTAssertTrue(store.isAnswered(first))
        store.apply(second)
        XCTAssertFalse(store.isAnswered(second))
        XCTAssertNil(store.errors["t"])
    }

    func testCancellingAFormPutsItsWordsBackInTheMessageBox() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0)
        store.apply(color)
        XCTAssertTrue(store.write(color.dialog!.options[1], text: "A warm green", approve: false, of: color) {})
        taken(store)
        let size = read("size", "Which size?", tab: 1)
        store.apply(size)
        store.act(.cancel, on: size)
        XCTAssertEqual(model.composerStore(for: "t", project: "shop", label: "").text, "")
        taken(store)
        XCTAssertEqual(model.composerStore(for: "t", project: "shop", label: "").text, "A warm green")
    }

    func testAnAnswerLostWithTheLinkSaysSoAndCanBeGivenAgain() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0), size = read("size", "Which size?", tab: 1)
        store.apply(color)
        store.pick(color.dialog!.options[0], of: color)
        store.handleConnectionReset()
        XCTAssertNil(store.picking["t"])
        XCTAssertEqual(store.errors["t"], AgentDialogStore.unreached)
        store.pick(color.dialog!.options[0], of: color)
        XCTAssertEqual(store.picking["t"], "1")
        taken(store)

        store.answers.composerAppeared("t")
        store.apply(color)
        XCTAssertTrue(store.answers.start(color.dialog!.options[1], of: color, agent: "Claude"))
        store.apply(size)
        for backOnItsWay in [true, false] {
            var told: [String] = []
            store.answer(store.answers.targets["t"]!, text: "Teal", approve: false, done: {}, failed: { told.append($0) })
            if !backOnItsWay { taken(store) }
            store.handleConnectionReset()
            XCTAssertEqual(told, [AgentDialogStore.unreached])
            XCTAssertFalse(store.acting.contains("t"))
            XCTAssertNotNil(store.answers.targets["t"], "still being written")
        }
    }

    func testANoteTooLongForTheQuestionIsNotSent() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0)
        store.apply(color)
        store.act(.note(String(repeating: "a", count: 1001)), on: color)
        XCTAssertTrue(store.sent.isEmpty)
        XCTAssertEqual(store.errors["t"], "That note is too long. Keep it under 1,000 characters.")
        store.act(.note(String(repeating: "a", count: 1000)), on: color)
        XCTAssertEqual(store.sent.count, 1)
    }

    func testACardOnScreenBeforeTheLinkIsUpIsReadOnceItIs() async {
        let model = AppModel()
        model.enterDemo()
        let store = model.agentDialogs, tab = "demo-storefront-claude"
        XCTAssertFalse(store.available)
        let card = Task { await store.follow(project: "storefront", terminal: tab, key: "k") }
        let end = Date().addingTimeInterval(5)
        while store.reads[tab] == nil, Date() < end { try? await Task.sleep(for: .milliseconds(50)) }
        XCTAssertNotNil(store.reads[tab])
        card.cancel()
    }

    func testARefusalSaysTheMacsOwnReason() async {
        let model = await demo(), store = model.agentDialogs
        let color = read("color", tab: 0)
        store.answers.composerAppeared("t")
        store.apply(color)
        XCTAssertTrue(store.answers.start(color.dialog!.options[1], of: color, agent: "Claude"))
        var told: [String] = []
        let target = store.answers.targets["t"]!
        for error in ["Couldn't type into the terminal.", "The question changed. Check it again before answering."] {
            store.answer(target, text: "Teal", approve: false, done: {}, failed: { told.append($0) })
            XCTAssertTrue(store.applyAnswer(reqId: store.sent.keys.first ?? "", error: error))
            XCTAssertEqual(told.last, error)
            XCTAssertEqual(store.answers.targets["t"] == nil, AgentDialogStore.saysGone(error))
        }
    }
}
