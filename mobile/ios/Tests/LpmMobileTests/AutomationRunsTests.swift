import XCTest
@testable import LpmMobile

/// The runs an automation has going, one per project: what each page calls them,
/// and what its Stop reaches.
final class AutomationRunsTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_000_000)

    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        let base: [String: Any] = [
            "id": "bump", "valid": true, "enabled": true, "running": true, "runKind": "prompt",
            "runningSince": 999_760, "targets": ["saas-app", "auth-service", "docs-site"],
        ]
        return AutomationJob(base.merging(fields) { $1 })
    }

    private func run(_ project: String, _ fields: [String: Any] = [:]) -> [String: Any] {
        ["project": project, "since": 999_760].merging(fields) { $1 }
    }

    private func stop(_ runs: [[String: Any]]?, on project: String = "saas-app") -> AutomationStopChoice? {
        automationStopChoice(job(runs.map { ["liveRuns": $0] } ?? [:]), project: project) { $0 }
    }

    private func title(_ runs: [[String: Any]]) -> String {
        automationRunsTitle("saas-app", runs.map(AutomationLiveRun.init), now: now) { $0 }
    }

    func testStopNamesHowManyRunsItEnds() {
        XCTAssertEqual(stop([run("saas-app")]), AutomationStopChoice(label: "Stop", project: "saas-app"))
        XCTAssertEqual(stop([run("saas-app"), run("auth-service"), run("docs-site")]),
                       AutomationStopChoice(label: "Stop all 3"))
        XCTAssertEqual(stop([run("docs-site")]), AutomationStopChoice(label: "Stop in docs-site", project: "docs-site"))
    }

    func testStopCountsOnlyWhatIsntStoppingYet() {
        let stopping: [String: Any] = ["stopping": true]
        XCTAssertEqual(stop([run("saas-app", stopping), run("auth-service"), run("docs-site")])?.label, "Stop all 2")
        XCTAssertEqual(stop([run("saas-app", stopping), run("docs-site")]),
                       AutomationStopChoice(label: "Stop in docs-site", project: "docs-site"))
        XCTAssertEqual(stop([run("saas-app", stopping)]), AutomationStopChoice(label: "Stop", disabled: true))
        XCTAssertEqual(stop([run("saas-app", stopping), run("docs-site", stopping)]),
                       AutomationStopChoice(label: "Stop all 2", disabled: true))
    }

    func testAnOlderMacKeepsTheBarItHad() {
        XCTAssertNil(stop(nil))
        XCTAssertEqual(automationRunBarTitle(job(["runningCount": 3])) { $0 }, "Stop 3 runs")
        XCTAssertEqual(automationRunBarTitle(job(["runningCount": 1])) { $0 }, "Stop run")
        let old = job(["runningStep": "copy", "takeOverIn": "saas-app"])
        let here = old.runHere("docs-site")
        XCTAssertTrue(here.running)
        XCTAssertNil(here.run)
        XCTAssertFalse(old.isStopping)
        XCTAssertEqual(automationRunPlaceText(here), "Copying the project…")
        XCTAssertEqual(here.takeOverIn, "saas-app")
        XCTAssertEqual(automationRunBarTitle(job(["running": false])) { $0 }, "Run in 3 projects")
        XCTAssertTrue(job(["running": false]).canRunNow)
    }

    func testAPageIsAboutTheRunInItsOwnProject() {
        let shared = job(["liveRuns": [run("docs-site", ["since": 999_000, "runningInName": "docs-site-2"])]])
        XCTAssertFalse(shared.runHere("saas-app").running)
        let there = shared.runHere("docs-site")
        XCTAssertEqual(there.since, 999_000)
        XCTAssertEqual(automationRunPlaceText(there), "Working in docs-site-2")
        XCTAssertNil(shared.runHere("docs-site").run?.follows)
    }

    func testTheTitleSaysWhereItRuns() {
        XCTAssertEqual(title([run("saas-app")]), "Running — 4m")
        XCTAssertEqual(title([run("saas-app", ["since": 999_990])]), "Running")
        XCTAssertEqual(title([run("saas-app"), run("docs-site")]), "Running here and in 1 more project — 4m")
        XCTAssertEqual(title([run("saas-app"), run("docs-site"), run("auth-service")]),
                       "Running here and in 2 more projects — 4m")
        XCTAssertEqual(title([run("docs-site")]), "Running in docs-site — 4m")
        XCTAssertEqual(title([run("docs-site"), run("auth-service", ["since": 995_680])]),
                       "Running in 2 other projects — 1h 12m")
        XCTAssertEqual(title([run("saas-app", ["stopping": true])]), "Stopping…")
        XCTAssertEqual(title([run("saas-app", ["stopping": true]), run("docs-site")]),
                       "Stopping here, still running in 1 more project")
    }

    func testAStopDuringTheCopySaysWhenItEnds() {
        func note(_ fields: [String: Any], _ kind: String = "prompt") -> String? {
            automationStoppingNote(job(["liveRuns": [run("saas-app", fields)]]).runHere("saas-app"), runKind: kind)
        }
        XCTAssertEqual(note(["stopping": true, "runningStep": "copy"]),
                       "It ends as soon as the project is copied. The agent won't start.")
        XCTAssertEqual(note(["stopping": true, "runningStep": "copy"], "cmd"),
                       "It ends as soon as the project is copied. The command won't start.")
        XCTAssertNil(note(["stopping": true]))
        XCTAssertNil(note(["runningStep": "copy"]))
    }

    func testARunShowsItsOwnQuestionsOnly() {
        func ask(_ id: String, _ project: String) -> [String: Any] {
            ["id": id, "status": "open", "project": project, "questions": [["id": "1", "text": "Go?"]]]
        }
        let shared = job(["liveRuns": [run("saas-app"), run("docs-site")],
                          "asks": [ask("a", "saas-app"), ask("b", "docs-site")]])
        XCTAssertEqual(shared.runningRunAsks(in: "saas-app").map(\.id), ["a"])
        XCTAssertEqual(shared.asksOutsideRun(in: "saas-app").map(\.id), ["b"])
        let old = job(["asks": [ask("a", "saas-app"), ask("b", "docs-site")]])
        XCTAssertEqual(old.runningRunAsks(in: "saas-app").map(\.id), ["a", "b"])
    }
}
