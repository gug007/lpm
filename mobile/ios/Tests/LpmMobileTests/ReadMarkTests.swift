import XCTest
@testable import LpmMobile

/// Reading a session leaves it unread until it's marked, over Demo Mode's agents.
@MainActor
final class ReadMarkTests: XCTestCase {
    private let source = AnswerSource(terminal: "demo-mobile-app-claude", project: "mobile-app")

    private func wait(_ what: String, until done: () -> Bool) async throws {
        let end = Date().addingTimeInterval(12)
        while !done() {
            if Date() > end { return XCTFail("Timed out: \(what)") }
            try await Task.sleep(for: .milliseconds(50))
        }
    }

    /// The session open, its agent unread.
    private func open() async throws -> (AppModel, Task<Void, Never>) {
        let model = AppModel()
        model.enterDemo()
        try await wait("the demo's agents") { model.projects.contains { !$0.seenEntries.isEmpty } }
        let agent = try XCTUnwrap(model.finishedAgent(terminal: source.terminal, project: source.project))
        XCTAssertTrue(agent.seen)
        model.conversations.seen.begin(source.terminal)
        XCTAssertNil(model.readMark(source), "read before it opened")
        model.markAgentUnread(agent, project: source.project)
        let reading = Task { await model.conversations.follow(source) }
        try await wait("the conversation") { !model.conversations.list(source.terminal).items.isEmpty }
        return (model, reading)
    }

    func testOnlyMarkingReadClearsItAndUndoBringsItBack() async throws {
        let (model, reading) = try await open()
        defer { reading.cancel(); model.exitDemo() }
        XCTAssertEqual(model.readMark(source), .unread)
        XCTAssertEqual(model.agentReplies().filter(\.unread).map(\.terminal), [source.terminal])

        model.markSessionRead(terminal: source.terminal, project: source.project)
        XCTAssertEqual(model.readMark(source), .read(undo: true))
        XCTAssertTrue(model.agentReplies().filter(\.unread).isEmpty)

        model.markSessionUnread(terminal: source.terminal, project: source.project)
        XCTAssertEqual(model.readMark(source), .unread)
        XCTAssertEqual(model.agentReplies().filter(\.unread).map(\.terminal), [source.terminal])
    }

    func testUndoGoesWithTheScreen() async throws {
        let (model, reading) = try await open()
        defer { reading.cancel(); model.exitDemo() }
        model.markSessionRead(terminal: source.terminal, project: source.project)
        model.conversations.seen.end(source.terminal)
        model.conversations.seen.begin(source.terminal)
        XCTAssertNil(model.readMark(source))
    }

    func testWhereTheMacDropsFinishedAgentsItReadsWithoutUndo() async throws {
        let (model, reading) = try await open()
        defer { reading.cancel(); model.exitDemo() }
        model.keepFinishedAgents = false
        XCTAssertEqual(model.readMark(source), .unread)
        model.markSessionRead(terminal: source.terminal, project: source.project)
        XCTAssertEqual(model.readMark(source), .read(undo: false))
        XCTAssertNil(model.finishedAgent(terminal: source.terminal, project: source.project))
    }
}
