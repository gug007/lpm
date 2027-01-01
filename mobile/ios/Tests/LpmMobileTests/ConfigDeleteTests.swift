import XCTest
@testable import LpmMobile

@MainActor
final class ConfigDeleteTests: XCTestCase {
    private func shop() -> Project {
        Project(["name": "shop",
                 "allServices": [["name": "web"], ["name": "db"]],
                 "profiles": [["name": "full", "services": ["web", "db"]]],
                 "actions": [["name": "test", "label": "Run Tests"], ["name": "lint", "label": "Lint"]]])
    }

    func testADeletedActionIsBackInItsPlaceOnUndo() {
        let model = AppModel()
        model.projects = [shop()]
        model.deleteFromConfig(.action, "test", label: "Run Tests", in: shop())
        XCTAssertEqual(model.projects[0].actions.map(\.name), ["lint"])
        XCTAssertEqual(model.heldConfigDelete?.message, "Run Tests deleted")
        model.undoConfigDelete()
        XCTAssertEqual(model.projects[0].actions.map(\.name), ["test", "lint"])
        XCTAssertNil(model.heldConfigDelete)
    }

    func testAListFromTheMacStaysWithoutIt() {
        let model = AppModel()
        model.projects = [shop()]
        model.deleteFromConfig(.service, "web", in: shop())
        XCTAssertEqual(model.heldConfigDelete?.hidden(from: [shop()])[0].allServices.map(\.name), ["db"])
    }

    func testAnotherDeleteSendsTheFirst() {
        let model = AppModel()
        model.projects = [shop()]
        model.deleteFromConfig(.profile, "full", in: shop())
        model.deleteFromConfig(.service, "db", in: shop())
        XCTAssertEqual(model.heldConfigDelete?.key, "db")
        model.finishConfigDelete()
        XCTAssertNil(model.heldConfigDelete)
    }

    func testASaveGoesOnceTheDeletesAreAnsweredAndKeepsItsEditorOpen() throws {
        let model = offline()
        defer { model.client?.disconnect() }
        let client = try XCTUnwrap(model.client), done = model.configMutationDoneToken
        model.projects = [shop()]
        model.deleteFromConfig(.profile, "full", in: shop())
        model.deleteFromConfig(.action, "test", in: shop())
        XCTAssertEqual(model.configDeletesInFlight, 1)
        model.saveProfile(project: "shop", name: "web", services: ["web"], previousName: nil)
        XCTAssertNil(model.heldConfigDelete)
        XCTAssertEqual(model.configDeletesInFlight, 2)
        XCTAssertEqual(model.waitingOnConfigDelete.count, 1)
        model.finishConfigDeletion(nil, client)
        XCTAssertEqual(model.waitingOnConfigDelete.count, 1)
        model.finishConfigDeletion("in use", client)
        XCTAssertTrue(model.waitingOnConfigDelete.isEmpty)
        XCTAssertEqual(model.actionError, "in use")
        XCTAssertTrue(model.configMutationInFlight)
        XCTAssertEqual(model.configMutationDoneToken, done)
    }

    func testTheFilesTextIsReadOnceTheDeleteIsAnswered() async throws {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        for _ in 0..<100 where model.projects.isEmpty { try await Task.sleep(for: .milliseconds(25)) }
        let project = try XCTUnwrap(model.projects.first { !$0.actions.isEmpty })
        model.deleteFromConfig(.action, project.actions[0].name, in: project)
        model.readConfig(project: project.name, layer: "project")
        XCTAssertEqual(model.waitingOnConfigDelete.count, 1)
        for _ in 0..<100 where model.configTextLoading { try await Task.sleep(for: .milliseconds(25)) }
        XCTAssertNotNil(model.configText)
        XCTAssertEqual(model.configDeletesInFlight, 0)
    }

    private func offline() -> AppModel {
        let model = AppModel()
        model.connect(host: "127.0.0.1", port: 9, credential: MacCredential(deviceId: "test", token: "test"))
        return model
    }
}
