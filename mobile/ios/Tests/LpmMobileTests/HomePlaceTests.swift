import SwiftUI
import XCTest
@testable import LpmMobile

final class HomePlaceTests: XCTestCase {
    private func path(_ project: String? = nil, _ routes: NotificationRoute...) -> NavigationPath {
        var path = NavigationPath()
        if let project { path.append(project) }
        routes.forEach { path.append($0) }
        return path
    }

    func testAnAutomationOpensOnItsOwnTabOverItsList() {
        var place = HomePlace()
        place.open(project: "storefront", [.changes(project: "storefront")], twoColumns: false)
        place.open([.automation(project: "blog", id: "weekly")], twoColumns: false)
        XCTAssertEqual(place.tab, .automations)
        XCTAssertEqual(place.automations, path(nil, .automation(project: "blog", id: "weekly")))
        XCTAssertEqual(place.projects, path("storefront", .changes(project: "storefront")))
    }

    func testEverythingElseOpensOnTheProjectsTab() {
        var place = HomePlace()
        place.select(.todos)
        place.open(project: "storefront", [.terminal(project: "storefront", id: "t1")], twoColumns: false)
        XCTAssertEqual(place.tab, .projects)
        XCTAssertEqual(place.projects, path("storefront", .terminal(project: "storefront", id: "t1")))
        place.select(.automations)
        place.open([.usage], twoColumns: false)
        XCTAssertEqual(place.tab, .projects)
        XCTAssertEqual(place.projects, path(nil, .usage))
        place.open(twoColumns: false)
        XCTAssertTrue(place.atProjects)
    }

    func testTabsKeepTheirPlace() {
        var place = HomePlace()
        place.open(project: "storefront", twoColumns: false)
        place.select(.automations)
        place.select(.projects)
        XCTAssertEqual(place.projects, path("storefront"))
    }

    func testAJumpFromAnOpenTerminalClosesItBehindAnotherTab() {
        var place = HomePlace()
        place.open(project: "storefront", [.terminal(project: "storefront", id: "t1")], twoColumns: false)
        place.open([.automation(project: "blog", id: "weekly")], twoColumns: false, offTerminal: true)
        XCTAssertTrue(place.projects.isEmpty)

        place.select(.todos)
        let visit = place.todosVisit
        place.open(project: "blog", twoColumns: false, offTerminal: true)
        XCTAssertNotEqual(place.todosVisit, visit)

        place.open([.usage], twoColumns: false, offTerminal: true)
        XCTAssertEqual(place.projects, path(nil, .usage))
    }

    func testTheSidebarStartsWhatItPicksAfresh() {
        var place = HomePlace()
        place.pick(.project("storefront"))
        place.projects.append(NotificationRoute.usage)
        place.open([.automation(project: "blog", id: "weekly")], twoColumns: true)
        XCTAssertEqual(place.sidebarPick, .tab(.automations))
        XCTAssertEqual(place.picked, "storefront")
        place.pick(.tab(.automations))
        XCTAssertTrue(place.automations.isEmpty)
        place.pick(.project("blog"))
        XCTAssertEqual(place.sidebarPick, .project("blog"))
        XCTAssertTrue(place.projects.isEmpty)
    }

    func testTurningTheScreenKeepsTheTabAndTheProjectPicked() {
        var place = HomePlace()
        place.pick(.project("storefront"))
        place.open([.automation(project: "blog", id: "weekly")], twoColumns: true)
        place.columnsChanged(two: false)
        XCTAssertEqual(place.tab, .automations)
        XCTAssertEqual(place.automations, path(nil, .automation(project: "blog", id: "weekly")))
        XCTAssertEqual(place.projects, path("storefront"))
        place.columnsChanged(two: true)
        XCTAssertTrue(place.projects.isEmpty)
        XCTAssertEqual(place.picked, "storefront")
    }

    func testAnotherMacStartsItsOwnTabsAfresh() {
        var place = HomePlace()
        place.open([.automation(project: "blog", id: "weekly")], twoColumns: false)
        let visit = place.todosVisit
        place.macChanged()
        XCTAssertTrue(place.automations.isEmpty)
        XCTAssertNotEqual(place.todosVisit, visit)
    }

    func testAProjectThatWentAwayIsNoLongerPicked() {
        var place = HomePlace()
        place.pick(.project("storefront"))
        place.projectsChanged(["blog"])
        XCTAssertNil(place.picked)
    }

    @MainActor func testOnlyAMacKnownToLackToDosHasNoTabForThem() {
        let model = AppModel()
        XCTAssertEqual(model.homeTabs, [.projects, .automations, .todos])
        model.todos.noteReady(features: [])
        XCTAssertEqual(model.homeTabs, [.projects, .automations])
        model.todos.noteReady(features: [LpmClient.todosFeature])
        XCTAssertEqual(model.homeTabs, [.projects, .automations, .todos])
    }
}
