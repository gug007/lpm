import XCTest
@testable import LpmMobile

/// What the automation editor holds Save for, and which agent "Default" names.
final class AutomationRunRulesTests: XCTestCase {
    private func prompt(agent: String = "", access: String = "read") -> JobEditorDraft {
        var draft = JobEditorDraft()
        draft.prompt = "Look around."
        draft.agent = agent
        draft.access = access
        return draft
    }

    private func runs(_ action: String, in targets: [String] = ["web"]) -> JobEditorDraft {
        var draft = JobEditorDraft()
        draft.runMode = "action"
        draft.action = action
        draft.targets = targets
        return draft
    }

    private func project(_ extra: [String: Any] = [:]) -> Project {
        let actions: [[String: Any]] = [
            ["name": "deploy"],
            ["name": "test", "cmd": "make test", "children": [["name": "test:unit"]]],
        ]
        return Project(["name": "web", "actions": actions].merging(extra) { $1 })
    }

    func testReadOnlyIsHeldBackFromOpenCodePickedOrAsTheDefault() {
        let claude = AutomationRunFacts(defaultAgent: "claude")
        let opencode = AutomationRunFacts(defaultAgent: "opencode")
        XCTAssertEqual(prompt(agent: "opencode").runProblem(claude), "OpenCode can't run read only.")
        XCTAssertEqual(prompt().runProblem(opencode), "OpenCode can't run read only.")
        XCTAssertNil(prompt(agent: "codex").runProblem(opencode))
        XCTAssertNil(prompt(access: "full").runProblem(opencode))
    }

    func testAnOlderMacsDefaultIsntJudged() {
        XCTAssertNil(prompt().runProblem(AutomationRunFacts()))
        XCTAssertEqual(prompt(agent: "opencode").runProblem(AutomationRunFacts()), "OpenCode can't run read only.")
    }

    func testAnActionItsProjectDoesntHaveHoldsSave() {
        let facts = AutomationRunFacts(actions: AutomationRunRules.actions(of: project()))
        XCTAssertNil(runs("deploy").runProblem(facts))
        XCTAssertNil(runs("test").runProblem(facts), "a split button runs its own command")
        XCTAssertNil(runs("test:unit").runProblem(facts))
        XCTAssertEqual(runs("").runProblem(facts), "Choose an action to run.")
        XCTAssertEqual(runs("deploy-preview").runProblem(facts), "Choose an action to run.")
        XCTAssertEqual(runs("deploy-preview").missingAction(in: facts.actions), "deploy-preview")
    }

    func testAnActionIsntCalledMissingWhileTheActionsCantBeRead() {
        let unreadable = [nil, project(["configError": "line 3"]),
                          project(["repoConfigError": ["error": "line 3", "actions": false]])]
        for project in unreadable {
            let actions = AutomationRunRules.actions(of: project)
            XCTAssertNil(actions)
            XCTAssertNil(runs("deploy-preview").runProblem(AutomationRunFacts(actions: actions)))
        }
        let services = project(["repoConfigError": ["error": "line 3", "actions": true]])
        XCTAssertNotNil(AutomationRunRules.actions(of: services))
    }

    func testAnActionSetForSeveralProjectsStaysUntilItChanges() {
        let saved = runs("deploy", in: ["web", "api"])
        XCTAssertTrue(saved.keepsSharedAction(of: saved, everyProject: false))
        XCTAssertFalse(runs("test", in: ["web", "api"]).keepsSharedAction(of: saved, everyProject: false))
        XCTAssertFalse(runs("deploy", in: ["web", "docs"]).keepsSharedAction(of: saved, everyProject: false))
        let standalone = runs("deploy", in: [])
        XCTAssertFalse(standalone.keepsSharedAction(of: standalone, everyProject: false))
        XCTAssertTrue(standalone.keepsSharedAction(of: standalone, everyProject: true))
    }

    func testDefaultNamesTheAgentOnlyWhereItsKnown() {
        XCTAssertEqual(AutomationRunRules.defaultLabel("codex"), "Default · Codex")
        XCTAssertEqual(AutomationRunRules.defaultLabel(nil), "Default")
        func agent(_ machines: [String]) -> String? {
            AutomationRunRules.defaultAgent("codex", machines: machines, hereId: "here")
        }
        XCTAssertEqual(agent([]), "codex")
        XCTAssertEqual(agent(["here", "any"]), "codex")
        XCTAssertNil(agent(["studio"]))
        XCTAssertNil(agent(["here", "studio"]))
    }

    func testTheJobsReplyCarriesTheDefaultAgent() {
        func agent(_ json: String) -> String? {
            guard case .jobs(_, _, let agent, _, _) = Wire.Inbound.parse(json) else { return "not a jobs reply" }
            return agent
        }
        XCTAssertEqual(agent(#"{"t":"jobs","ok":true,"jobs":[],"defaultAgent":"codex"}"#), "codex")
        XCTAssertNil(agent(#"{"t":"jobs","ok":true,"jobs":[]}"#))
    }

    func testALongProjectListIsSearchedByEveryWord() {
        let projects = ["Docs site", "docs-api", "saas-app"].map { Project(["name": $0]) }
        XCTAssertEqual(AutomationRunRules.matching(projects, "DOCS si").map(\.name), ["Docs site"])
        XCTAssertEqual(AutomationRunRules.matching(projects, " ").count, 3)
    }

    func testAWeekWithNoDayPickedWaitsForOne() {
        var draft = JobEditorDraft()
        XCTAssertFalse(draft.missesDays)
        draft.weekly = true
        XCTAssertTrue(draft.missesDays)
        draft.days = ["mon"]
        XCTAssertFalse(draft.missesDays)
        draft.days = []
        draft.scheduleMode = "interval"
        XCTAssertFalse(draft.missesDays)
    }

    func testEveryProjectSaysWhyItCant() {
        XCTAssertNil(prompt().everyProjectProblem(on: "", tracker: ""))
        XCTAssertEqual(runs("deploy").everyProjectProblem(on: "", tracker: ""), "An action belongs to one project")
        var event = prompt()
        event.keptSchedule = ["on": "mailReceived"]
        XCTAssertEqual(event.everyProjectProblem(on: "mailReceived", tracker: ""),
                       "An email starts one run, not one in each project")
        XCTAssertNotNil(event.everyProjectProblem(on: "issueLabeled", tracker: "linear"))
        XCTAssertNil(event.everyProjectProblem(on: "issueLabeled", tracker: ""))
        XCTAssertNil(event.everyProjectProblem(on: "ciFailed", tracker: ""))
        event.everyProject = true
        XCTAssertNil(event.everyProjectProblem(on: "mailReceived", tracker: ""), "it already does")
    }

    func testAnAgentThatIsntInstalledIsNamedPickedOrAsTheDefault() {
        XCTAssertEqual(prompt(agent: "codex").missingAgent(among: ["codex"], defaultAgent: "claude"), "codex")
        XCTAssertEqual(prompt().missingAgent(among: ["codex"], defaultAgent: "codex"), "codex")
        XCTAssertNil(prompt().missingAgent(among: ["codex"], defaultAgent: "claude"))
        XCTAssertNil(runs("deploy").missingAgent(among: ["codex"], defaultAgent: "codex"))
        XCTAssertEqual(automationMissingAgentNote("codex", on: "Studio"),
                       "Codex isn't installed on Studio, so its runs can't start.")
    }

    func testADuplicateIsNamedApart() {
        XCTAssertEqual(automationCopyName("Fix CI", taken: ["Fix CI"]), "Fix CI copy")
        XCTAssertEqual(automationCopyName("Fix CI", taken: ["Fix CI copy", "Fix CI copy 2"]), "Fix CI copy 3")
    }
}
