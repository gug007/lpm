import XCTest
@testable import LpmMobile

/// Answers in the user's own words: how long one may be, where one written and not sent stays,
/// what goes in with Submit, and what comes back when the question is cancelled.
@MainActor
final class AskWordsTests: XCTestCase {
    private func raw(_ id: String = "d", question: String = "Which pages?", ticked: Set<String> = [],
                     own: String = "", tabs: [String]? = nil) -> [String: Any] {
        let boxes = [("1", "Login"), ("2", "Search")]
            .map { ["key": $0.0, "label": $0.1, "checked": ticked.contains($0.0)] as [String: Any] }
        let box: [String: Any] = ["key": "3", "label": "Type something", "typed": true, "input": true,
                                  "text": own, "checked": !own.isEmpty]
        var raw: [String: Any] = ["id": id, "question": question, "options": boxes + [box],
                                  "submit": ["key": "\t", "label": "Submit"]]
        if let tabs { raw["tabs"] = tabs.map { ["label": $0] } }
        return raw
    }

    private func dialog(_ id: String = "d", question: String = "Which pages?", ticked: Set<String> = [],
                        own: String = "", tabs: [String]? = nil) -> AgentDialog {
        AgentDialog(raw(id, question: question, ticked: ticked, own: own, tabs: tabs))!
    }

    private func read(_ dialog: [String: Any]) -> AgentDialogRead {
        AgentDialogRead(["project": "shop", "terminalId": "t", "key": "k", "ts": 7, "dialog": dialog])
    }

    // MARK: length

    func testALongAnswerIsToldAndNeverCut() {
        XCTAssertFalse(AskWords.isTooLong(String(repeating: "a", count: 1000)))
        XCTAssertTrue(AskWords.isTooLong(String(repeating: "a", count: 1001)))
        XCTAssertFalse(AskWords.isTooLong(String(repeating: "a", count: 1000) + "\n\n   \n"), "blank ends aren't typed")
        XCTAssertEqual(AskWords.tooLong, "That answer is too long. Keep it under 1,000 characters.")
    }

    func testAnAnswerTooLongForTheQuestionStaysWhereItWasWritten() {
        let store = AgentDialogStore()
        let read = self.read(raw())
        store.answers.composerAppeared("t")
        XCTAssertTrue(store.answers.start(read.dialog!.options[2], of: read, agent: "Claude"))
        var told: [String] = []
        store.answer(store.answers.targets["t"]!, text: String(repeating: "a", count: 1001), approve: false,
                     done: { XCTFail("nothing was sent") }, failed: { told.append($0) })
        XCTAssertEqual(told, [AskWords.tooLong])
        XCTAssertNotNil(store.answers.targets["t"])
        XCTAssertNil(store.picking["t"])
    }

    // MARK: written and not sent

    func testAHalfWrittenAnswerStaysWithItsQuestion() {
        let drafts = AskDrafts(), pages = dialog(), box = pages.options[2]
        let color = dialog("e", question: "Which color?")
        drafts.keep("Blog", for: box, of: pages, in: "t")
        XCTAssertNil(drafts.text(box, of: color, in: "t"))
        XCTAssertNil(drafts.drafted(in: color, of: "t"))
        XCTAssertEqual(drafts.text(box, of: dialog("f", ticked: ["1"]), in: "t"), "Blog", "a box ticked meanwhile")
        XCTAssertEqual(drafts.drafted(in: pages, of: "t")?.key, "3")
        XCTAssertNil(drafts.text(box, of: pages, in: "u"), "another tab")
        drafts.keep(nil, for: box, of: pages, in: "t")
        XCTAssertNil(drafts.drafted(in: pages, of: "t"))
    }

    func testTheDraftsGoOnceTheAgentMovesOn() {
        let store = AgentDialogStore()
        let shown = read(raw())
        store.apply(shown)
        store.drafts.keep("Blog", for: shown.dialog!.options[2], of: shown.dialog!, in: "t")
        store.apply(read(raw("e", question: "Which color?")))
        XCTAssertNotNil(store.drafts.drafted(in: shown.dialog!, of: "t"))
        store.apply(AgentDialogRead(["project": "shop", "terminalId": "t", "dialog": NSNull()]))
        XCTAssertNil(store.drafts.drafted(in: shown.dialog!, of: "t"))
    }

    // MARK: with Submit

    func testAnOwnChoiceWrittenAndNotAddedGoesInBeforeSubmit() throws {
        let first = dialog(), box = first.options[2]
        var row = try XCTUnwrap(AgentAskTicks(writing: "Blog", in: box, of: first))
        XCTAssertEqual(row.text, "Blog")
        XCTAssertEqual(row.shown(box), true)
        XCTAssertTrue(row.add(first.submit!))
        XCTAssertFalse(row.wrote(in: first))
        let added = dialog("e", own: "Blog")
        XCTAssertTrue(row.wrote(in: added))
        XCTAssertEqual(row.next(in: added)?.key, "\t")
    }

    func testAnEmptyOwnChoiceTakesTheOneAddedBack() throws {
        let first = dialog(own: "Blog"), box = first.options[2]
        let row = try XCTUnwrap(AgentAskTicks(writing: "", in: box, of: first))
        XCTAssertEqual(row.shown(box), false)
        XCTAssertFalse(row.wrote(in: first))
        XCTAssertTrue(row.wrote(in: dialog("e")))
        XCTAssertTrue(AskWords(option: box, text: "Bl og").stands, "wrapped on screen")
        XCTAssertFalse(AskWords(option: box, text: "").stands)

        let target = AskAnswerTarget(read: read(raw(own: "Blog")), option: box, agent: "Claude")
        XCTAssertTrue(target.clears)
        XCTAssertEqual(target.placeholder, "Send it empty to remove your choice…")
    }

    // MARK: cancelled

    func testCancellingAFormHandsBackTheWordsGivenToIt() {
        let own = OwnAnswers(), tabs = ["Pages", "Color", "Submit"]
        let pages = dialog(tabs: tabs), color = dialog("e", question: "Which color?", tabs: tabs)
        own.note("Blog", to: pages, in: "t")
        own.note(" Teal ", to: color, in: "t")
        XCTAssertEqual(own.words("t", from: pages), "Blog\n\nTeal")
        own.note("", to: pages, in: "t")
        XCTAssertEqual(own.words("t", from: pages), "Teal", "taken back before")
        XCTAssertNil(own.words("t", from: dialog("f", question: "Run it?")), "another question's words stay its own")
        XCTAssertNil(own.words("u", from: pages))
        own.forget("t")
        XCTAssertNil(own.words("t", from: color))
    }

    func testWordsComeBackOnlyInAnEmptyMessageBox() {
        let model = AppModel()
        model.handBack("Blog", terminal: "t", project: "shop")
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        XCTAssertEqual(composer.text, "Blog")
        composer.text = "Something else"
        model.handBack("Teal", terminal: "t", project: "shop")
        XCTAssertEqual(composer.text, "Something else")
    }
}
