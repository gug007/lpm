import XCTest
@testable import LpmMobile

/// What an automation's runs remember, and the way to it from its page.
final class AutomationMemoryTests: XCTestCase {
    private func job(_ fields: [String: Any]) -> AutomationJob {
        AutomationJob(["id": "fix-ci", "project": "web", "valid": true, "enabled": true].merging(fields) { $1 })
    }

    func testItSaysWhenThePickedProjectsRunsLastSavedIt() throws {
        let memory = try XCTUnwrap(job(["memory": ["session": "job-fix-ci", "saved": [["project": "web", "at": 1_000]]]]).memory)
        let now = Date(timeIntervalSince1970: 1_000 + 2 * 3_600)
        XCTAssertEqual(memory.session, "job-fix-ci")
        XCTAssertEqual(memory.savedText(in: "web", now: now), "Saved 2h ago")
        XCTAssertEqual(memory.savedText(in: "docs", now: now), "Nothing saved yet")
    }

    func testOneThatKeepsNoneHasNone() {
        XCTAssertNil(job([:]).memory)
        XCTAssertNil(AutomationMemory(["session": ""]))
    }

    @MainActor
    func testDemoModesReleaseNotesOpenWhatTheyRemember() async throws {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        await until {
            model.loadAutomations()
            return !model.automations.isEmpty
        }
        let memory = try XCTUnwrap(model.automations.first { $0.id == "release-notes" }?.memory)
        XCTAssertNotNil(memory.saved["blog"])
        XCTAssertNil(model.automations.first { $0.id == "weekly-deps" }?.memory)
        model.memory.openSession("blog", name: memory.session)
        await until { model.memory.document("blog", name: memory.session) != nil }
        XCTAssertEqual(model.memory.document("blog", name: memory.session)?.title, "Release notes")
    }

    @MainActor
    private func until(_ done: () -> Bool) async {
        for _ in 0..<100 where !done() { try? await Task.sleep(for: .milliseconds(50)) }
    }
}
