import XCTest
@testable import LpmMobile

/// The desktop's askSummary.test.ts, and what an answer looks like on the card.
final class AskSummaryTests: XCTestCase {
    private func summary(_ details: [String], question: String = "Do you want to proceed?", more: [String] = [],
                         remarks: [String] = [], agent: String = "Claude") -> AskSummary {
        AskSummary(agent, AgentDialog(id: "d", question: question, details: details, options: [], more: more,
                                      remarks: remarks))
    }

    func testSaysACommandIsToRunWhatForAndTheCommandAlone() {
        let claude = summary(["Bash command", "Clears the old build", "rm -rf dist"], more: ["  && make"])
        XCTAssertEqual(claude.title, "Claude wants to run a command")
        XCTAssertEqual(claude.purpose, "Clears the old build")
        XCTAssertEqual(claude.command, "rm -rf dist\n  && make")
        XCTAssertNil(claude.words)

        let codex = summary(["Environment: local", "Reason: Publish it?", "$ npm publish"],
                            question: "Would you like to run the following command?", agent: "Codex")
        XCTAssertEqual(codex.title, "Codex wants to run a command")
        XCTAssertEqual(codex.purpose, "Publish it?")
        XCTAssertEqual(codex.command, "npm publish")
        XCTAssertNil(summary(["Bash command", "make train"]).purpose)
    }

    func testKeepsWhereACommandWouldRunWhenThatIsntTheMac() {
        XCTAssertEqual(summary(["Environment: staging", "Reason: Publish it?", "$ npm publish"]).purpose,
                       "Environment: staging\nPublish it?")
    }

    func testKeepsAQuestionThatAsksMoreThanAYes() {
        let asked = summary(["Bash command", "curl example.com"], question: "Allow this command to use the network?")
        XCTAssertEqual(asked.title, "Allow this command to use the network?")
        XCTAssertEqual(asked.command, "curl example.com")
    }

    func testPartsWhatTheAgentSaysAboutACommandFromTheCommand() {
        let asked = summary(["Bash command", "npm run dev", "It can't be", "checked"], remarks: ["It can't be checked"])
        XCTAssertEqual(asked.command, "npm run dev")
        XCTAssertEqual(asked.remarks, ["It can't be checked"])
        XCTAssertEqual(summary(["Bash command", "npm run dev"], remarks: ["Elsewhere"]).remarks, [])
    }

    func testNamesTheFileAnEditChangesAndHowMuch() throws {
        let asked = summary(["Edit file", "qa/lib/", "painted.js", "1 -const t = Date.now();",
                             "1 +const t = performance.now();", "2 +await painted;", "9   }", "It is hot"],
                            question: "Do you want to make this edit to painted.js?")
        XCTAssertEqual(asked.title, "Claude wants to edit painted.js")
        XCTAssertEqual(asked.path, "qa/lib/painted.js")
        XCTAssertEqual(asked.counts?.added, 2)
        XCTAssertEqual(asked.counts?.removed, 1)
        XCTAssertEqual(asked.remarks, ["It is hot"])
        let code = try XCTUnwrap(asked.code)
        XCTAssertEqual(code.rows, [
            .code(.del, text: "const t = Date.now();", old: 1, new: nil),
            .code(.add, text: "const t = performance.now();", old: nil, new: 1),
            .code(.add, text: "await painted;", old: nil, new: 2),
            .hunk(line: 9, section: ""),
            .code(.ctx, text: " }", old: nil, new: 9),
        ])
        XCTAssertFalse(code.words.isEmpty, "the words that changed are marked")
    }

    func testSaysANewFileIsToWriteWithNothingToCount() throws {
        let asked = summary(["Create file", "notes.md", "1 # Notes", "2", "3 - one"],
                            question: "Do you want to create notes.md?")
        XCTAssertEqual(asked.title, "Claude wants to write notes.md")
        XCTAssertNil(asked.counts)
        XCTAssertTrue(try XCTUnwrap(asked.code).whole)
        XCTAssertEqual(asked.code?.rows.last, .code(.ctx, text: "- one", old: nil, new: 3))
    }

    func testLeavesAnyOtherQuestionAndItsWordsAsTheScreenHasThem() {
        let trust = summary(["/Users/dev/projects/acme"], question: "Accessing workspace:")
        XCTAssertEqual(trust.title, "Accessing workspace:")
        XCTAssertEqual(trust.words, "/Users/dev/projects/acme")
        XCTAssertNil(summary([], question: "Which color?").words)
    }

    func testFillsOnlyThePlainAnswerEnterWouldPick() {
        var yes = AgentDialogOption(key: "1", label: "Yes", description: "", typed: false, selected: true)
        let no = AgentDialogOption(key: "2", label: "No", description: "", typed: false)
        XCTAssertFalse(AgentDialog(id: "d", question: "", details: [], options: [yes, no]).listsOptions)
        XCTAssertTrue(yes.fills(listed: false))
        XCTAssertFalse(no.fills(listed: false))
        XCTAssertFalse(yes.fills(listed: true), "a ring, among answers that explain themselves")
        yes.checked = true
        XCTAssertFalse(yes.fills(listed: false), "a ticked box")
        let chat = AgentDialogOption(key: "3", label: "Chat about this", description: "", typed: true, chat: true)
        XCTAssertTrue(AgentDialog(id: "d", question: "", details: [], options: [no, chat]).listsOptions)
    }
}
