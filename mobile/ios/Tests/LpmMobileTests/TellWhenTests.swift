import XCTest
@testable import LpmMobile

/// "Tell Me When It Finishes": what the Mac says runs, what it will tell the end
/// of, and the news.
@MainActor
final class TellWhenTests: XCTestCase {
    private func event(_ frame: String) -> TellWhenEvent? {
        guard case let .tellWhen(event) = Wire.Inbound.parse(frame) else { return nil }
        return event
    }

    private func news(_ frame: String) -> TellWhenNews? {
        guard case let .news(news) = event(frame) else { return nil }
        return news
    }

    private func sent(_ text: String) -> [String: String] {
        (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: String] ?? [:]
    }

    func testWhatRunsInATerminalIsRead() {
        XCTAssertEqual(
            event(#"{"t":"terminalRun","id":"web-1","run":{"run":"7-1","name":"npm test","startedAt":1793300000000}}"#),
            .run(terminal: "web-1", TerminalRun(run: "7-1", name: "npm test", startedAt: 1_793_300_000_000)))
        XCTAssertEqual(event(#"{"t":"terminalRun","id":"web-1","run":{"run":"7-2","name":""}}"#),
                       .run(terminal: "web-1", TerminalRun(run: "7-2", name: "", startedAt: nil)))
        XCTAssertEqual(event(#"{"t":"terminalRun","id":"web-1","run":null}"#), .run(terminal: "web-1", nil))
    }

    func testAskingNamesTheCommandOrTheAction() {
        XCTAssertEqual(sent(Wire.tellWhen(project: "web", terminal: "web-1", run: "7-1")),
                       ["t": "tellWhen", "project": "web", "terminal": "web-1", "run": "7-1"])
        XCTAssertEqual(sent(Wire.tellWhen(project: "web", runId: "r", label: "Deploy")),
                       ["t": "tellWhen", "project": "web", "runId": "r", "label": "Deploy"])
        XCTAssertEqual(sent(Wire.tellWhenCancel(terminal: "web-1")), ["t": "tellWhenCancel", "terminal": "web-1"])
        XCTAssertEqual(sent(Wire.tellWhenCancel(runId: "r")), ["t": "tellWhenCancel", "runId": "r"])
    }

    func testTheMacsListIsTheOneKept() {
        let store = AppModel().tellWhen
        store.apply([TellWhenWait(id: "old", project: "web", name: "make")])
        guard case let .waits(waits) = event(
            #"{"t":"tellWhens","waits":[{"project":"web","name":"npm test","terminal":"web-1"},{"project":"web","name":"Deploy","runId":"r"}]}"#)
        else { return XCTFail("not read as the list") }
        store.apply(waits)
        XCTAssertTrue(store.isArmed("web-1"))
        XCTAssertTrue(store.isArmed("r"))
        XCTAssertFalse(store.isArmed("old"))
        store.handleConnectionReset()
        XCTAssertTrue(store.isArmed("web-1"), "the Mac keeps it while the phone is away")
    }

    func testACommandThatWasOverSaysHowItWent() {
        let model = AppModel()
        var said: [String] = []
        model.tellWhen.say = { said += [$0, $1] }
        model.tellWhen.apply([TellWhenWait(id: "web-1", project: "web", name: "npm test")])
        guard case let .answer(over) = event(
            #"{"t":"tellWhen","ok":true,"terminal":"web-1","over":true,"body":"npm test succeeded after 5s."}"#)
        else { return XCTFail("not read as the answer") }
        model.tellWhen.apply(over)
        XCTAssertFalse(model.tellWhen.isArmed("web-1"))
        XCTAssertEqual(said, ["Heads up", "npm test succeeded after 5s."])
    }

    func testARefusalTakesTheTickBack() {
        let model = AppModel()
        var said: [String] = []
        model.tellWhen.say = { said += [$0, $1] }
        model.tellWhen.apply([TellWhenWait(id: "r", project: "web", name: "Deploy")])
        guard case let .answer(armed) = event(#"{"t":"tellWhen","ok":true,"runId":"r"}"#),
              case let .answer(refused) = event(
                #"{"t":"tellWhen","ok":false,"runId":"r","error":"That action is already over."}"#)
        else { return XCTFail("not read as the answer") }
        model.tellWhen.apply(armed)
        XCTAssertTrue(model.tellWhen.isArmed("r"))
        model.tellWhen.apply(refused)
        XCTAssertFalse(model.tellWhen.isArmed("r"))
        XCTAssertEqual(said, ["Couldn't complete that", "That action is already over."])
    }

    func testTheNewsOpensTheTabWhileThereIsOne() {
        let kept = news(#"{"t":"tellWhenDone","project":"web","terminal":"web-1","title":"Web","body":"npm test finished.","ts":1,"tab":true}"#)
        XCTAssertEqual(kept?.terminalId, "web-1")
        let closed = news(#"{"t":"tellWhenDone","project":"web","terminal":"web-1","title":"Web","body":"npm test was stopped: its tab was closed.","ts":1,"tab":false}"#)
        XCTAssertEqual(closed?.id, "web-1")
        XCTAssertNil(closed?.terminalId)
        let action = news(#"{"t":"tellWhenDone","project":"web","runId":"r","title":"Web","body":"Deploy succeeded.","ts":1,"tab":false}"#)
        XCTAssertEqual(action?.id, "r")
        XCTAssertNil(action?.terminalId)
    }

    func testAnOlderMacOffersNothing() {
        let store = AppModel().tellWhen
        store.apply(terminal: "web-1", run: TerminalRun(run: "7-1", name: "npm test", startedAt: nil))
        XCTAssertFalse(store.available)
        XCTAssertNil(store.run(in: TerminalInfo(["id": "web-1", "project": "web"])))
    }
}

/// The demo Mac's side.
final class DemoTellWhenTests: XCTestCase {
    private let terminal = "demo-storefront-1"

    private func demo() -> (DemoServer, () -> [[String: Any]]) {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        return (server, { replies })
    }

    private func wait(_ replies: () -> [[String: Any]], for t: String) async -> [String: Any]? {
        let end = Date().addingTimeInterval(5)
        while Date() < end {
            if let o = replies().last(where: { $0["t"] as? String == t }) { return o }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        return nil
    }

    @MainActor
    private func run(_ server: DemoServer, seconds: Double) -> String {
        server.demoRunCommand(terminal, "npm run build --prod", seconds: seconds, output: "Done.")
        return server.world.terminalRuns[terminal]?.run ?? ""
    }

    @MainActor
    func testTheCommandAskedAboutIsToldOnce() async {
        let (server, replies) = demo()
        let id = run(server, seconds: 1.2)
        server.receive(Wire.tellWhen(project: "storefront", terminal: terminal, run: id))
        let news = await wait(replies, for: "tellWhenDone")
        XCTAssertEqual(news?["body"] as? String, "npm run build succeeded after 1s.")
        XCTAssertEqual(news?["terminal"] as? String, terminal)
        XCTAssertEqual(news?["tab"] as? Bool, true)
        XCTAssertTrue(server.world.tellWhenWaits.isEmpty)
        XCTAssertFalse(server.demoRunsCommand(terminal))
    }

    @MainActor
    func testCtrlCStopsIt() async {
        let (server, replies) = demo()
        let id = run(server, seconds: 60)
        server.receive(Wire.tellWhen(project: "storefront", terminal: terminal, run: id))
        server.receive(Wire.json(["t": "in", "id": terminal, "d": "\u{03}"]))
        let news = await wait(replies, for: "tellWhenDone")
        XCTAssertEqual(news?["body"] as? String, "npm run build was stopped.")
    }

    @MainActor
    func testOneThatEndedAnswersWithHowItWent() async {
        let (server, replies) = demo()
        let id = run(server, seconds: 60)
        server.demoInterruptCommand(terminal)
        server.receive(Wire.tellWhen(project: "storefront", terminal: terminal, run: id))
        let answer = await wait(replies, for: "tellWhen")
        XCTAssertEqual(answer?["over"] as? Bool, true)
        XCTAssertEqual(answer?["body"] as? String, "npm run build was stopped.")
    }

    @MainActor
    func testTurnedOffOrClosedSaysNothing() async {
        let (server, replies) = demo()
        let id = run(server, seconds: 0.6)
        server.receive(Wire.tellWhen(project: "storefront", terminal: terminal, run: id))
        server.receive(Wire.tellWhenCancel(terminal: terminal))
        XCTAssertTrue(server.world.tellWhenWaits.isEmpty)
        try? await Task.sleep(nanoseconds: 900_000_000)
        XCTAssertFalse(replies().contains { $0["t"] as? String == "tellWhenDone" })

        let next = run(server, seconds: 60)
        server.receive(Wire.tellWhen(project: "storefront", terminal: terminal, run: next))
        server.demoCloseTerminal("storefront", terminal)
        XCTAssertTrue(server.world.tellWhenWaits.isEmpty)
    }

    @MainActor
    func testABackgroundActionIsToldToo() async {
        let (server, replies) = demo()
        let now = Date().timeIntervalSince1970
        server.world.backgroundRuns = [DemoWorld.BgRun(
            runId: "r", project: "storefront", label: "Deploy", startedAt: Int(now) - 9, startedRef: now - 9.5,
            duration: 10, lines: [])]
        server.receive(Wire.tellWhen(project: "storefront", runId: "r", label: "Deploy"))
        let news = await wait(replies, for: "tellWhenDone")
        XCTAssertEqual(news?["body"] as? String, "Deploy succeeded after 10s.")
        XCTAssertEqual(news?["runId"] as? String, "r")
        XCTAssertNil(news?["terminal"])
    }
}
