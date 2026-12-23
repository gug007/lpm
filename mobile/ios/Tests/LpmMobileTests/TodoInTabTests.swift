import XCTest
@testable import LpmMobile

/// A to-do sent to a tab that's open waits in that tab's prompt box until it is
/// sent from there.
final class TodoInTabTests: XCTestCase {
    private let server = DemoServer()

    private func send(_ fields: [String: Any]) { server.receive(Wire.json(fields)) }

    private func demo(_ id: String) throws -> DemoTodo {
        try XCTUnwrap(server.world.todos.first { $0.id == id })
    }

    private func item(_ fields: [String: Any]) throws -> TodoItem {
        try XCTUnwrap(TodoItem(["id": "a", "project": "shop", "text": "Fix the cart\nIt drops the last item."]
            .merging(fields) { _, new in new }))
    }

    private func agentTab(in project: String) throws -> DemoWorld.Terminal {
        try XCTUnwrap(server.world.terminals[project]?.first { !$0.cli.isEmpty })
    }

    func testTheFrameNamesTheOpenTab() throws {
        let frame = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.todoRun(id: "a", openTab: "shop-2", send: false).utf8)) as? [String: Any])
        XCTAssertEqual(frame["t"] as? String, "todoRun")
        XCTAssertEqual(frame["where"] as? String, "tab")
        XCTAssertEqual(frame["tab"] as? String, "shop-2")
        XCTAssertEqual(frame["send"] as? Bool, false)
        XCTAssertNil(frame["agent"])
    }

    func testItReadsAsWaitingInThatTabUntilItRuns() throws {
        XCTAssertNil(try item([:]).waitingTab)
        XCTAssertEqual(try item(["tab": "shop|shop-2"]).waitingTab?.tab, "shop-2")
        XCTAssertNil(try item(["tab": "shop|shop-2", "status": "running"]).waitingTab)
    }

    @MainActor
    func testAPromptStaysTheToDoItIsUntilItIsClearedOrSent() {
        let store = ComposerStore(termId: "t", project: "shop", label: "Claude", model: AppModel())
        store.applyRemoteDraft(text: "Fix the cart", rev: 1, origin: "mac", isSeed: false, todo: "a")
        store.text = "Repair the basket"
        XCTAssertEqual(store.activeTab.todo, "a")

        store.newTab()
        store.text = "yes, go ahead"
        XCTAssertNil(store.activeTab.todo, "another prompt is no to-do's")
        store.afterSend()
        XCTAssertEqual(store.activeTab.todo, "a")

        store.text = "  "
        store.text = "Something else"
        XCTAssertNil(store.activeTab.todo)
    }

    @MainActor
    func testAPromptLetGoOfOnTheMacIsNoLongerTheToDoHere() {
        let store = ComposerStore(termId: "t", project: "shop", label: "Claude", model: AppModel())
        store.applyRemoteDraft(text: "Fix the cart", rev: 1, origin: "mac", isSeed: true, todo: "a")
        XCTAssertEqual(store.activeTab.todo, "a")
        store.applyRemoteDraft(text: "Fix the cart", rev: 2, origin: "mac", isSeed: false, todo: nil)
        XCTAssertEqual(store.text, "Fix the cart")
        XCTAssertNil(store.activeTab.todo)
        store.applyRemoteDraft(text: "Fix the cart", rev: 3, origin: "mac", isSeed: true, todo: "a")
        XCTAssertEqual(store.activeTab.todo, "a")
    }

    @MainActor
    func testSentFromThePhoneItRunsHoweverItIsReworded() async throws {
        let (model, tab, _) = try await waitingInTab()
        let composer = model.composerStore(for: tab.id, project: tab.project, label: tab.label)
        composer.text = "Stripe calls should be tried again"
        XCTAssertTrue(model.submit(tab.id, composer.text, todo: composer.activeTab.todo))
        composer.afterSend()
        await waitUntil { model.todos.items.first { $0.id == "todo-2" }?.status == .running }
        let running = try XCTUnwrap(model.todos.items.first { $0.id == "todo-2" })
        XCTAssertEqual(running.status, .running)
        XCTAssertEqual(running.tabRef?.tab, tab.id)
        XCTAssertNil(model.todos.error)
    }

    @MainActor
    func testAChatStartedFromItInTheTabItWaitsInMarksItOnce() async throws {
        let (model, tab, todo) = try await waitingInTab()
        XCTAssertTrue(model.submit(tab.id, todo.text))
        model.todos.run(todo, agent: tab.cli, tab: tab.id)
        await waitUntil { model.todos.items.first { $0.id == "todo-2" }?.status == .running }
        try? await Task.sleep(nanoseconds: 400_000_000)
        XCTAssertNil(model.todos.error)
    }

    /// Demo Mode with "todo-2" waiting in the prompt box of an open agent tab.
    @MainActor
    private func waitingInTab() async throws -> (AppModel, TerminalInfo, TodoItem) {
        let model = AppModel()
        model.enterDemo()
        await waitUntil { model.todos.loaded && model.connection == .ready }
        model.loadTerminals("storefront")
        await waitUntil { !model.agentTabs("storefront").isEmpty }
        let tab = try XCTUnwrap(model.agentTabs("storefront").first)
        let composer = model.composerStore(for: tab.id, project: tab.project, label: tab.label)
        let hooks = TerminalHooks(seed: { _, _, _, _ in }, output: { _ in }, submit: { _ in }, capture: { _, done in done("") })
        model.terminalScreens.open(tab.id, key: model, hooks: hooks)
        let todo = try XCTUnwrap(model.todos.items.first { $0.id == "todo-2" })
        model.todos.run(todo, openTab: tab.id, send: false)
        await waitUntil { composer.activeTab.todo == "todo-2" && model.todos.items.contains { $0.waitingTab?.tab == tab.id } }
        XCTAssertEqual(composer.text, todo.text)
        return (model, tab, todo)
    }

    @MainActor
    private func waitUntil(_ condition: @MainActor () -> Bool, seconds: Double = 5) async {
        let end = Date().addingTimeInterval(seconds)
        while !condition(), Date() < end {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
    }

    func testTheDemoMacPutsItInTheTabsPromptBox() throws {
        let tab = try agentTab(in: "storefront")
        send(["t": "todoRun", "id": "todo-2", "where": "tab", "tab": tab.id, "send": false])
        let waiting = try demo("todo-2")
        XCTAssertEqual(waiting.status, "todo")
        XCTAssertEqual(waiting.tab, "storefront|\(tab.id)")
        XCTAssertEqual(waiting.runAt, 0)
        XCTAssertEqual(server.world.composerDrafts[tab.id]?.text, waiting.text)
        XCTAssertEqual(server.world.composerDrafts[tab.id]?.todo, "todo-2")

        send(["t": "composerDraft", "id": tab.id, "text": "Reworded"])
        XCTAssertEqual(server.world.composerDrafts[tab.id]?.todo, "todo-2")

        send(["t": "todoRun", "id": "todo-2", "agent": tab.cli, "tab": tab.id])
        XCTAssertEqual(try demo("todo-2").status, "running")
        XCTAssertEqual(try demo("todo-2").tab, "storefront|\(tab.id)")
    }

    func testClearingThePromptItWaitsInLetsItGo() throws {
        let tab = try agentTab(in: "storefront")
        send(["t": "todoRun", "id": "todo-2", "where": "tab", "tab": tab.id, "send": false])
        send(["t": "composerDraft", "id": tab.id, "text": ""])
        XCTAssertEqual(try demo("todo-2").tab, "")
        XCTAssertEqual(try demo("todo-2").status, "todo")
    }

    func testSendNowRunsItOnThatTab() throws {
        let tab = try agentTab(in: "storefront")
        send(["t": "todoRun", "id": "todo-2", "where": "tab", "tab": tab.id, "send": true])
        let running = try demo("todo-2")
        XCTAssertEqual(running.status, "running")
        XCTAssertEqual(running.agent, tab.cli)
        XCTAssertEqual(running.tab, "storefront|\(tab.id)")
    }

    func testATabThatIsNotAnAgentsIsRefused() throws {
        let refused = expectation(description: "refused")
        server.deliver = { text in
            if text.contains("No agent tab called") { refused.fulfill() }
        }
        send(["t": "todoRun", "id": "todo-2", "where": "tab", "tab": "nowhere", "send": false])
        wait(for: [refused], timeout: 2)
        XCTAssertEqual(try demo("todo-2").tab, "")
    }
}
