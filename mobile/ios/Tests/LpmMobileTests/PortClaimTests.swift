import XCTest
@testable import LpmMobile

/// Who a typed port already belongs to. The cases are the desktop's (`portClaims.test.ts`).
final class PortClaimTests: XCTestCase {
    private func projects() throws -> [Project] {
        let json = """
            [{"name": "shop", "label": "Storefront", "allServices": [{"name": "web", "port": 3000}, {"name": "api", "port": 4000}],
              "actions": [{"name": "docs", "port": [3001]}]},
             {"name": "shop-copy", "parentName": "shop", "portOffset": 100,
              "allServices": [{"name": "web", "port": 3100, "configPort": 3000}, {"name": "api", "port": 4100, "configPort": 4000}]},
             {"name": "blog", "label": "Blog", "allServices": [{"name": "site", "port": 5000}, {"name": "admin", "port": 5101}]},
             {"name": "box", "isRemote": true, "allServices": [{"name": "job", "port": 6000}]}]
            """
        let list = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [[String: Any]])
        return list.map(Project.init)
    }

    private func claim(_ port: Int, in name: String, editing: String = "", saved: Int = 0) throws -> PortClaim? {
        let all = try projects()
        let project = try XCTUnwrap(all.first { $0.name == name })
        return PortClaim(port: port, savedPort: saved, services: project.allServices.filter { $0.name != editing },
                         project: project, projects: all)
    }

    func testNamesTheProjectsOwnService() throws {
        let claim = try XCTUnwrap(claim(3000, in: "shop"))
        XCTAssertEqual(claim.text, "web already uses port 3000, so they can't run together.")
        XCTAssertEqual(claim.next, 3002, "3001 is an action's")
        XCTAssertNil(try self.claim(3000, in: "shop", editing: "web", saved: 3000))
    }

    func testNamesAnotherProjectsServiceUnlessThePortWasThereAlready() throws {
        XCTAssertEqual(try claim(5000, in: "shop")?.text, "site in Blog already uses port 5000, so they can't run together.")
        XCTAssertNil(try claim(5000, in: "shop", saved: 5000))
        XCTAssertNil(try claim(6000, in: "shop"), "on its own server")
        XCTAssertNil(try claim(5000, in: "box"))
    }

    func testACopyComparesWhereItListens() throws {
        XCTAssertEqual(try claim(3000, in: "shop-copy")?.service, "web")
        XCTAssertEqual(try claim(5001, in: "shop-copy")?.service, "admin")
        XCTAssertNil(try claim(5000, in: "shop-copy"))
    }

    func testNothingForAFreePortOrNone() throws {
        XCTAssertNil(try claim(8080, in: "shop"))
        XCTAssertNil(try claim(0, in: "shop"))
        let web = try projects()[0].allServices
        let last = PortClaim(port: 65535, savedPort: 0, services: [Service(["name": "z", "port": 65535])] + web,
                             project: try projects()[0], projects: [])
        XCTAssertEqual(last?.next, 0)
    }
}
