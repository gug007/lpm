import XCTest
@testable import LpmMobile

/// What a start would miss: what the phone reads, how the sheet counts it, what
/// Start anyway remembers, and the demo Mac sorting its blog out.
final class StartCheckTests: XCTestCase {
    private func items(_ json: String) throws -> [StartItem] {
        let value = try JSONSerialization.jsonObject(with: Data(json.utf8))
        return try XCTUnwrap(StartItem.list(value))
    }

    private let two = """
        [{"id": "packages:web", "kind": "packages", "title": "Packages aren't installed in web",
          "detail": "web needs them to run.", "action": "Install", "command": "pnpm install", "started": true},
         {"id": "tool:uv", "kind": "tool", "title": "uv isn't installed", "detail": "",
          "action": null, "command": null, "started": false},
         {"title": "No id"}]
        """

    func testReadsWhatTheMacFound() throws {
        let items = try items(two)
        XCTAssertEqual(items.map(\.id), ["packages:web", "tool:uv"])
        XCTAssertEqual(items[0].action, "Install")
        XCTAssertEqual(items[0].command, "pnpm install")
        XCTAssertTrue(items[0].started)
        XCTAssertNil(items[1].action)
        XCTAssertNil(StartItem.list(NSNull()))
    }

    func testTheTitleCounts() throws {
        var start = HeldStart(project: "portal", label: "Portal", profile: "", items: try items(two))
        XCTAssertEqual(start.title, "2 things to sort out before Portal can start")
        start.items.removeLast()
        XCTAssertEqual(start.title, "1 thing to sort out before Portal can start")
        start.items = []
        XCTAssertEqual(start.title, "Portal is ready to start")
    }

    func testOneServiceIsNamedAndAskedAboutAlone() throws {
        let start = HeldStart(project: "portal", label: "Portal", profile: "", service: "api", items: Array(try items(two).prefix(1)))
        XCTAssertEqual(start.title, "1 thing to sort out before api can start")

        let asked = { (frame: String) in try JSONSerialization.jsonObject(with: Data(frame.utf8)) as? [String: String] }
        XCTAssertEqual(try asked(Wire.startCheck(project: "portal", profile: "", service: "api"))?["service"], "api")
        XCTAssertNil(try asked(Wire.startCheck(project: "portal", profile: ""))?["service"])
    }

    func testStartAnywayIsRememberedPerProject() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "start-check-tests"))
        defaults.removePersistentDomain(forName: "start-check-tests")
        let anyway = StartAnyway(defaults: defaults)
        let items = try items(two)
        anyway.remember("mac/portal", [items[0]])
        anyway.remember("mac/portal", [items[1]])
        XCTAssertEqual(anyway.known("mac/portal"), ["packages:web", "tool:uv"])
        XCTAssertEqual(anyway.known("mac/other"), [])
    }

    func testTheDemoMacSortsItsBlogOut() throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        let ids = { StartItem.list(replies.last { $0["items"] != nil }?["items"])?.map(\.id) }

        server.receive(Wire.startCheck(project: "storefront", profile: ""))
        pump()
        XCTAssertEqual(ids(), [])
        server.receive(Wire.startCheck(project: "blog", profile: ""))
        pump()
        XCTAssertEqual(ids(), ["packages:", "env:.env"])

        server.receive(Wire.startFix(project: "blog", profile: "", id: "env:.env"))
        pump()
        XCTAssertEqual(replies.last { $0["t"] as? String == "startFix" }?["open"] as? String, ".env")
        XCTAssertEqual(ids(), ["packages:"])
    }

    private func pump() { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
}
