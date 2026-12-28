import XCTest
@testable import LpmMobile

/// A message written while no question was up never answers one that came up since: it goes
/// back in the tab's message box, and what a review sent stays in the review.
@MainActor
final class HeldPromptTests: XCTestCase {
    private func model(_ status: String) -> AppModel {
        let model = AppModel()
        model.projects = [Project(["name": "shop", "statusEntries": [
            ["key": "claude_code_t", "value": status, "priority": 30, "timestamp": 42, "paneID": "t"],
        ]])]
        return model
    }

    func testAPromptAQuestionCameUpUnderGoesBackInTheMessageBox() {
        let model = model("Waiting")
        model.promptWent("Also update the README", in: "t", project: "shop", heldBy: PromptHold(page: "ask"))
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        XCTAssertEqual(composer.text, "Also update the README")
        XCTAssertEqual(composer.notice?.text, "Answer the question first")
        XCTAssertEqual(PromptHold(page: "ask"), .asks)
    }

    func testAMessageForAHelperComesBackAsItWasWritten() {
        let model = model("Waiting")
        let sent = ConversationAgentsTray.forwarded(to: "Find \"slow\" tests", "Skip the e2e ones\n\nand the docs")
        model.promptWent(sent, in: "t", project: "shop", heldBy: .asks)
        XCTAssertEqual(model.composerStore(for: "t", project: "shop", label: "").text,
                       "Skip the e2e ones\n\nand the docs")
    }

    func testAPromptThatWaitedForTheLinkDoesNotAnswerAQuestionAskedMeanwhile() {
        let model = model("Waiting")
        XCTAssertTrue(model.holdsPrompts(terminal: "t", project: "shop"))
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        composer.waiting = [WaitingPrompt(text: "Also update the README"), WaitingPrompt(text: "Then test it")]
        composer.sendWaiting()
        XCTAssertTrue(composer.waiting.isEmpty)
        XCTAssertEqual(composer.tabs.map(\.text), ["Also update the README", "Then test it"])
        XCTAssertEqual(composer.notice?.text, "Answer the question first")
    }

    func testAMessageForAHelperThatWaitedForTheLinkComesBackAsItWasWritten() {
        let model = model("Waiting")
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        composer.waiting = [WaitingPrompt(text: ConversationAgentsTray.forwarded(to: "Find callers", "Also tests"))]
        composer.sendWaiting()
        XCTAssertEqual(composer.text, "Also tests")
    }

    func testAPromptWaitsOnWhileNothingIsAsked() {
        let model = model("Running")
        XCTAssertFalse(model.holdsPrompts(terminal: "t", project: "shop"))
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        composer.waiting = [WaitingPrompt(text: "Also update the README")]
        composer.sendWaiting()
        XCTAssertEqual(composer.waiting.count, 1, "no link: it still waits")
        XCTAssertEqual(composer.text, "")
    }

    func testAMessageForAHelperNeverAnswersClaudesQuestion() {
        let read = AgentDialogRead(["project": "shop", "terminalId": "t", "key": "k", "ts": 7, "dialog": [
            "id": "d", "question": "Which color?",
            "options": [["key": "1", "label": "Red"],
                        ["key": "2", "label": "Type something.", "typed": true, "input": true, "text": ""]],
        ]])
        let reply = AskReply(read, agent: "Claude", writes: true)
        guard case .answer = reply else { return XCTFail("in Claude's own chat it answers") }
        XCTAssertEqual(reply.toHelper, .wait)
        XCTAssertEqual(AskReply.prompt.toHelper, .prompt)
    }

    func testAReviewsCommentsStayWhileTheirAgentAsks() throws {
        let model = model("Waiting"), store = model.reviewComments
        store.save(ReviewComment(path: "retry.ts", side: .right, line: 2, code: "const retries = 5", body: "Why 5?"),
                   in: "shop", on: nil)
        let prompt = try XCTUnwrap(store.take("shop", for: "t"))
        model.sendWritten(prompt, to: "t", project: "shop")
        let composer = model.composerStore(for: "t", project: "shop", label: "")
        XCTAssertEqual(composer.text, prompt)
        XCTAssertEqual(composer.notice?.text, "Answer the question first")
        XCTAssertEqual(store.all("shop").count, 1)

        model.promptWent("Yes", in: "t", project: "shop", heldBy: nil)
        XCTAssertEqual(store.all("shop").count, 1, "another message")
        model.promptWent(prompt, in: "t", project: "shop", heldBy: nil)
        XCTAssertTrue(store.all("shop").isEmpty)
    }

    func testAnAgentThatAsksIsMarkedWhereOneIsPicked() {
        let terminal = TerminalInfo(["id": "t", "project": "shop", "label": "Claude", "cli": "claude"])
        XCTAssertTrue(model("Waiting").waitsOnYou(terminal))
        XCTAssertFalse(model("Running").waitsOnYou(terminal))
    }
}
