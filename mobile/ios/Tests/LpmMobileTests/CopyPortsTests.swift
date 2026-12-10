import XCTest
@testable import LpmMobile

/// Give each copy its own ports: what the phone reads, what it sends, what the
/// Duplicate sheet shows, and the demo Mac moving its copies' ports.
final class CopyPortsTests: XCTestCase {
    private func project(_ json: String) throws -> Project {
        Project(try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]))
    }

    private func original() throws -> Project {
        try project("""
            {"name": "web", "label": "Web", "copyPorts": 100, "allServices": [
              {"name": "next", "cmd": "next dev -p 3000", "port": 3000},
              {"name": "api", "cmd": "node api.js --port=$PORT", "port": 3001},
              {"name": "worker", "cmd": "node worker.js", "port": 0}]}
            """)
    }

    private func copy(_ name: String, offset: Int?) throws -> Project {
        try project(#"{"name": "\#(name)", "parentName": "web", "copyPorts": 100"#
            + (offset.map { #", "portOffset": \#($0)"# } ?? "") + "}")
    }

    func testACopyReadsItsStepAndHowFarItsPortsMoved() throws {
        let copy = try project("""
            {"name": "web-2", "parentName": "web", "copyPorts": 100, "portOffset": 200,
             "allServices": [{"name": "next", "cmd": "next dev", "port": 3200, "configPort": 3000,
                              "configCmd": "next dev -p $PORT"}]}
            """)
        XCTAssertEqual(copy.copyPorts, 100)
        XCTAssertEqual(copy.portOffset, 200)
        let next = try XCTUnwrap(copy.allServices.first)
        XCTAssertEqual(next.port, 3200)
        XCTAssertEqual(next.configPort, 3000)
        XCTAssertEqual(next.configCmd, "next dev -p $PORT")
    }

    func testAnOlderMacLeavesEveryCopyOnTheOriginalsPorts() throws {
        let p = try project(#"{"name": "web", "allServices": [{"name": "next", "cmd": "next dev", "port": 3000}]}"#)
        XCTAssertNil(p.copyPorts)
        XCTAssertNil(p.portOffset)
        XCTAssertNil(p.allServices.first?.configPort)
        XCTAssertEqual(p.allServices.first?.configCmd, "next dev")
    }

    func testTheOriginalsServicesOnAPortFlagOneWhoseCommandNamesIt() throws {
        XCTAssertEqual(CopyPorts.portedServices(try original()), [
            .init(name: "next", port: 3000, fixed: true),
            .init(name: "api", port: 3001, fixed: false),
        ])
    }

    func testAPortOnlyCountsAsNamedOnItsOwn() {
        XCTAssertTrue(CopyPorts.names(3000, in: "next dev -p 3000"))
        XCTAssertTrue(CopyPorts.names(3000, in: "3000"))
        XCTAssertTrue(CopyPorts.names(3000, in: "--port=3000 --host"))
        XCTAssertFalse(CopyPorts.names(3000, in: "next dev -p 30001"))
        XCTAssertFalse(CopyPorts.names(3000, in: "serve 13000"))
        XCTAssertFalse(CopyPorts.names(3000, in: "echo $3000"))
    }

    func testADefaultOnAPortLpmSetsDoesNotCount() {
        XCTAssertFalse(CopyPorts.names(3000, in: "python3 -m http.server ${PORT:-3000}"))
        XCTAssertFalse(CopyPorts.names(3000, in: "serve --port ${LPM_PORT_WEB-3000}"))
        XCTAssertTrue(CopyPorts.names(3000, in: "serve --port ${DEV_PORT:-3000}"))
    }

    func testNewCopiesTakeTheLowestSlotsNoCopyHolds() throws {
        let copies = [try copy("web-2", offset: 100), try copy("web-3", offset: 300), try copy("web-4", offset: nil)]
        XCTAssertEqual(CopyPorts.nextSlots(copies: copies, step: 100, count: 1), [2])
        XCTAssertEqual(CopyPorts.nextSlots(copies: copies, step: 100, count: 3), [2, 4, 5])
        XCTAssertEqual(CopyPorts.nextSlots(copies: [], step: 100, count: 1), [1])
    }

    func testThePlanShowsThreePortsAndTrailsOffAfter() {
        XCTAssertEqual(CopyPorts.plan(3000, slots: [1], step: 100), "3100")
        XCTAssertEqual(CopyPorts.plan(3000, slots: [1, 2, 3], step: 100), "3100 · 3200 · 3300")
        XCTAssertEqual(CopyPorts.plan(3000, slots: [1, 3, 4, 5], step: 100), "3100 · 3300 · 3400…")
    }

    func testEachLinePadsTheNamesSoThePortsLineUp() throws {
        XCTAssertEqual(CopyPorts.lines(CopyPorts.portedServices(try original()), slots: [2, 4], step: 100),
                       ["next  3000 → 3200 · 3400", "api   3001 → 3201 · 3401"])
    }

    func testACopyFindsItsOriginal() throws {
        let all = [try original(), try copy("web-2", offset: 100)]
        XCTAssertEqual(CopyPorts.original(of: all[1], in: all).name, "web")
        XCTAssertEqual(CopyPorts.original(of: all[0], in: all).name, "web")
        let off = all[1].withCopyPorts(nil)
        XCTAssertNil(off.copyPorts)
        XCTAssertNil(off.portOffset)
    }

    func testTheSwitchSendsTheStepOrNullForOff() throws {
        let on = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(Wire.setCopyPorts(project: "web-2", step: 100).utf8)) as? [String: Any])
        XCTAssertEqual(on["t"] as? String, "setCopyPorts")
        XCTAssertEqual(on["project"] as? String, "web-2")
        XCTAssertEqual(on["step"] as? Int, 100)
        let off = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(Wire.setCopyPorts(project: "web", step: nil).utf8)) as? [String: Any])
        XCTAssertTrue(off["step"] is NSNull)
    }

    func testTheMacsReplySaysWhyItRefused() {
        guard case let .setCopyPorts(project, error) = Wire.Inbound.parse(#"{"t":"setCopyPorts","project":"web","ok":true}"#) else {
            return XCTFail("not read as a copies' ports reply")
        }
        XCTAssertEqual(project, "web")
        XCTAssertNil(error)
        guard case let .setCopyPorts(_, refused) = Wire.Inbound.parse(#"{"t":"setCopyPorts","project":"web"}"#) else {
            return XCTFail("not read as a copies' ports reply")
        }
        XCTAssertEqual(refused, "Couldn't change the copies' ports.")
    }

    func testTheDemoMacMovesEachCopysPortsOnceTheOriginalSaysSo() {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        server.demoAddProject(name: "storefront-2", copyOf: "storefront")
        server.demoAddProject(name: "storefront-3", copyOf: "storefront")
        func info(_ name: String) -> [String: Any] {
            server.world.projectDict(server.world.project(named: name)!)
        }
        XCTAssertNil(info("storefront-3")["copyPorts"])

        server.receive(Wire.setCopyPorts(project: "storefront-3", step: 100))
        XCTAssertEqual(replies.last?["ok"] as? Bool, true)
        XCTAssertEqual(info("storefront")["copyPorts"] as? Int, 100)
        XCTAssertNil(info("storefront")["portOffset"])
        XCTAssertEqual(info("storefront-3")["portOffset"] as? Int, 200)
        let services = info("storefront-3")["allServices"] as? [[String: Any]] ?? []
        XCTAssertEqual(services.map { $0["port"] as? Int }, [3200, 4200, 0])
        XCTAssertEqual(services.map { $0["configPort"] as? Int }, [3000, 4000, nil])

        // A copy of a copy is the original's, on the lowest slot left.
        server.world.projects.removeAll { $0.name == "storefront-2" }
        server.demoAddProject(name: "storefront-4", copyOf: "storefront-3")
        XCTAssertEqual(info("storefront-4")["parentName"] as? String, "storefront")
        XCTAssertEqual(info("storefront-4")["portOffset"] as? Int, 100)

        server.receive(Wire.setCopyPorts(project: "storefront", step: nil))
        XCTAssertNil(info("storefront-3")["copyPorts"])
        XCTAssertEqual((info("storefront-3")["allServices"] as? [[String: Any]])?.first?["port"] as? Int, 3000)

        server.receive(Wire.setCopyPorts(project: "storefront", step: 0))
        XCTAssertEqual(replies.last?["error"] as? String, "0 can't be a step between copies' ports")
    }
}
