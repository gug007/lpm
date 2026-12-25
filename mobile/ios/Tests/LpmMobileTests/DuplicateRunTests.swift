import XCTest
@testable import LpmMobile

/// What "Run in duplicates" starts in the copies, and what it sends them and this terminal.
@MainActor
final class DuplicateRunTests: XCTestCase {
    private func action(_ name: String, _ cmd: String, _ extra: [String: Any] = [:]) -> [String: Any] {
        ["name": name, "type": "terminal", "cmd": cmd].merging(extra) { $1 }
    }

    private func project(_ actions: [[String: Any]]) -> Project {
        Project(["name": "web", "actions": actions])
    }

    private func seeded(_ project: Project, action: String = "", agent: String = "") -> DuplicateOptions {
        var options = DuplicateOptions()
        options.match(DuplicateRun(prompt: "Fix it", action: action, agent: agent), in: project)
        return options
    }

    private var test: [String: Any] { action("test", "npm test") }
    private var claude: [String: Any] { action("claude", "claude --model opus") }
    private var codex: [String: Any] { action("codex", "codex") }

    func testTheCopiesRunTheActionTheTerminalWasStartedFrom() {
        let web = project([claude, test, ["name": "more", "children": [action("more:review", "claude \"Review\"")]]])
        XCTAssertEqual(seeded(web, action: "test", agent: "claude").actionName, "test")
        XCTAssertEqual(seeded(web, action: "more:review").actionName, "more:review")
        XCTAssertEqual(seeded(web, action: "gone", agent: "claude").actionName, "claude", "the project dropped it")
    }

    func testElseTheFirstActionThatOpensAnAgentTheTerminalsOwnBefore() {
        let web = project([test, claude, codex])
        XCTAssertEqual(seeded(web).actionName, "claude")
        XCTAssertEqual(seeded(web, agent: "codex").actionName, "codex")
        XCTAssertEqual(seeded(web, agent: "gemini").actionName, "claude")
        XCTAssertEqual(seeded(web).runMode, .action)
    }

    func testAnAgentWithATaskOfItsOwnOrThatAsksFirstIsPassedOver() {
        let web = project([action("fix", "claude \"Fix the tests\""), action("ask", "claude", ["prompt": "Review"]),
                           action("issue", "claude", ["inputs": [["key": "id"]]]),
                           action("quiet", "claude", ["type": "background"]), codex])
        XCTAssertEqual(seeded(web, agent: "claude").actionName, "codex")
    }

    func testElseTheTerminalsAgentAsACommand() {
        let known = seeded(project([test]), agent: "claude")
        XCTAssertEqual([known.runMode.rawValue, known.command], ["command", "claude"])
        let shell = seeded(project([]))
        XCTAssertEqual([shell.runMode.rawValue, shell.command], ["command", ""])
    }

    func testOnlyCopiesThatRunAnAgentGetThePrompt() {
        let web = project([test, claude, action("quiet", "claude -p hi", ["type": "background"])])
        let run = DuplicateRun(prompt: "Fix it", files: ["/up/a.jpg"])
        func sent(_ mode: RunMode, action: String = "", command: String = "") -> String {
            var options = DuplicateOptions()
            options.prompt = "Fix the cart"
            options.runMode = mode
            options.actionName = action
            options.command = command
            return options.forCopies(of: run, in: web).prompt
        }
        XCTAssertEqual(sent(.action, action: "claude"), "Fix the cart /up/a.jpg")
        XCTAssertEqual(sent(.command, command: "cd app && codex"), "Fix the cart /up/a.jpg")
        XCTAssertEqual(sent(.action, action: "test"), "")
        XCTAssertEqual(sent(.action, action: "quiet"), "")
        XCTAssertEqual(sent(.command, command: "npm test"), "")
        XCTAssertEqual(sent(.command), "")
        XCTAssertEqual(sent(.none, action: "claude", command: "claude"), "")
    }

    func testAPromptTakesThePlaceOfTheActionsOwnTaskOrGoesToTheTerminalsAgent() {
        let web = project([action("fix", "claude --model opus \"Fix the tests\""),
                           action("sum", "git log | claude -p \"Sum this up\"")])
        func sent(_ name: String, _ prompt: String, agent: String) -> [String] {
            let run = DuplicateRun(prompt: prompt, action: name, agent: agent)
            var options = seeded(web, action: name, agent: agent)
            options.prompt = prompt
            XCTAssertEqual(options.promptsCopies(of: run, in: web), name == "fix" || !agent.isEmpty)
            let copies = options.forCopies(of: run, in: web)
            return [copies.runMode == .action ? copies.actionName : copies.command, copies.prompt]
        }
        XCTAssertEqual(sent("fix", "Tidy up", agent: "codex"), ["fix", "Tidy up"])
        XCTAssertEqual(sent("sum", "Tidy up", agent: "codex"), ["codex", "Tidy up"])
        XCTAssertEqual(sent("sum", "Tidy up", agent: ""), ["sum", ""])
        XCTAssertEqual(sent("sum", " ", agent: "codex"), ["sum", ""], "a blank prompt leaves it its own task")
    }

    func testTheAgentThatStartsInPlaceOfAnActionIsNamedOnlyWhenItDoes() {
        let web = project([action("fix", "claude \"Fix the tests\""), action("sum", "git log | claude -p \"Sum this up\""), test])
        func starts(_ name: String, _ prompt: String = "Tidy up", agent: String = "codex") -> String? {
            var options = seeded(web, action: name, agent: agent)
            options.prompt = prompt
            return options.standIn(for: DuplicateRun(prompt: prompt, action: name, agent: agent), in: web)
        }
        XCTAssertEqual(starts("sum"), "codex")
        XCTAssertNil(starts("sum", " "), "a blank prompt leaves it its own task")
        XCTAssertNil(starts("sum", agent: ""))
        XCTAssertNil(starts("fix"))
        XCTAssertNil(starts("test"))
    }

    func testAPlainDuplicateKeepsAPromptNothingWouldTake() {
        let web = project([claude, action("sum", "git log | claude -p \"Sum this up\""), test])
        var options = DuplicateOptions()
        options.prompt = "Tidy up"
        func field(_ mode: RunMode, _ name: String = "", command: String = "") -> [String] {
            options.runMode = mode
            options.actionName = name
            options.command = command
            return options.agentTakesPrompt(in: web) ? ["shown", options.sent(in: web).prompt] : [options.sent(in: web).prompt]
        }
        XCTAssertEqual(field(.action, "claude"), ["shown", "Tidy up"])
        XCTAssertEqual(field(.action, "sum"), [""])
        XCTAssertEqual(field(.action, "test"), [""])
        XCTAssertEqual(field(.command, command: "npm test"), [""])
        XCTAssertEqual(field(.none), [""])
        XCTAssertEqual(field(.command, command: "npx codex"), ["shown", "Tidy up"], "it comes back")
    }

    func testNewTabOffersATaskOnlyToAnAgentThatTakesOneAndFixWithSkipsTheRest() {
        let web = project([claude, action("sum", "git log | claude -p \"Sum this up\"")])
        let agents = [AgentOption(["id": "claude", "label": "Claude Code"])]
        let options = launchpadTabs(web.actions, project: "web", agents: agents).flatMap(\.options)
        XCTAssertEqual(options.map(\.id), ["claude", "sum"])
        XCTAssertEqual(options.map(\.takesTask), [true, false])
        XCTAssertEqual(launchpadTabs([], project: "web", agents: agents).flatMap(\.options).map(\.takesTask), [true])
        XCTAssertEqual(launchpadTabs(web.actions, project: "web", agents: agents, skipOwnTasks: true).map(\.id), ["claude"])
    }

    func testWhichCommandsAPromptCanBeHandedTo() {
        func takes(_ cmd: String) -> Bool { takesPrompt(cmd, agent: agentCLI(in: cmd, among: HandoffAgent.all.map(\.cli))!) }
        for cmd in ["claude", "claude \"x\"", "claude /review", "claude 'Don'\\''t stop'", "claude -p \"x y\" --verbose",
                    "claude --settings '{\"ultracode\":true}' \"x y\"", "claude \"x y\" --add-dir ../lib",
                    "claude --allowedTools Edit \"Bash(git *)\"", "claude --append-system-prompt \"$(cat rules.md)\"",
                    "cd \"my app\" && npx claude \"x y\"", "cat notes.md | claude -p", "claude \"x y\"\n",
                    "codex exec --json \"x\" -m gpt-6", "codex -c 'model=\"a b\"' \"x y\"", "codex resume --last",
                    "gemini -y -p \"x\"", "gemini --prompt-interactive=\"x y\"", "opencode ~/app --prompt \"x\"",
                    "opencode run \"x\" --auto"] {
            XCTAssertTrue(takes(cmd), cmd)
        }
        for cmd in ["cat notes.md | claude -p \"sum it up\"", "claude -p \"sum it up\" | tee log", "claude \"x y\" && echo done",
                    "claude \"x y\"\necho done", "claude \"$(cat task.md)\"", "claude $(cat task.md)", "claude < task.md",
                    "claude \"one\" \"two\"", "claude \"one\"' two'", "claude fix the tests", "claude --some-new-flag \"x y\"",
                    "codex exec -", "codex resume abc \"x y\"", "opencode run fix the tests", "opencode serve",
                    "gemini -p \"one\" \"two\"", "bash -c \"cd app; claude 'x y'\"", "claude \"x y"] {
            XCTAssertFalse(takes(cmd), cmd)
        }
    }

    func testTheFilesFollowThePromptAndABlankOneSendsNothing() {
        let run = DuplicateRun(prompt: "Fix it", files: ["/up/a.jpg", "/up/b.pdf"])
        XCTAssertEqual(run.body("Fix the cart"), "Fix the cart /up/a.jpg /up/b.pdf")
        XCTAssertEqual(run.body("Fix the cart\n"), "Fix the cart\n/up/a.jpg /up/b.pdf")
        XCTAssertEqual(run.body(" \n"), "")
        XCTAssertEqual(DuplicateRun(prompt: "").body("Fix the cart"), "Fix the cart")
    }

    func testTheTabNamesTheActionThatOpenedIt() {
        XCTAssertEqual(TerminalInfo(["id": "t", "action": "review"]).action, "review")
        XCTAssertEqual(TerminalInfo(["id": "t"]).action, "")
    }

    // MARK: this terminal's run

    private func store(_ statuses: Attachment.Status...) -> ComposerStore {
        let store = ComposerStore(termId: "t", project: "web", label: "Claude", model: AppModel())
        store.text = "Fix the badge"
        store.tabs[0].attachments = statuses.map {
            var file = Attachment(kind: .file, filename: "a.txt", mime: "text/plain", thumbnail: nil)
            file.status = $0
            return file
        }
        return store
    }

    func testThisTerminalGetsThePromptWithItsFilesAndTheFieldEmpties() throws {
        let store = store(.uploaded("/up/a.txt"), .uploaded("/up/b.txt"))
        let terminal = TerminalInfo(["id": "t", "cli": "claude", "action": "review"])
        let first = try XCTUnwrap(FirstCopy(store.activeTab, total: 3, terminal: terminal))
        XCTAssertEqual(first.run.copies, 2)
        XCTAssertEqual([first.run.action, first.run.agent], ["review", "claude"])
        var sent: [String] = []
        XCTAssertTrue(store.sendFirstCopy(first, prompt: "Fix the cart badge") { sent.append($0); return true })
        XCTAssertEqual(sent, ["Fix the cart badge /up/a.txt /up/b.txt"])
        XCTAssertEqual(store.text, "")
        XCTAssertTrue(store.activeTab.attachments.isEmpty)
    }

    func testWhatCannotGoOrIsBlankStaysWithItsFiles() throws {
        let store = store(.uploaded("/up/a.txt"))
        let first = try XCTUnwrap(FirstCopy(store.activeTab, total: 2, terminal: nil))
        XCTAssertFalse(store.sendFirstCopy(first, prompt: "Fix the badge") { _ in false })
        XCTAssertFalse(store.sendFirstCopy(first, prompt: " ") { _ in XCTFail("sent a blank prompt"); return true })
        XCTAssertEqual(store.text, "Fix the badge")
        XCTAssertEqual(store.activeTab.attachments.map(\.macPath), ["/up/a.txt"])
    }

    func testAFileStillUploadingHoldsItAndOneThatFailedStays() throws {
        XCTAssertNil(FirstCopy(store(.uploading).activeTab, total: 2, terminal: nil))
        let store = store(.uploaded("/up/a.txt"), .failed("Upload failed"))
        let first = try XCTUnwrap(FirstCopy(store.activeTab, total: 2, terminal: nil))
        XCTAssertTrue(first.lostFile)
        XCTAssertEqual(first.run.files, ["/up/a.txt"])
        XCTAssertTrue(store.sendFirstCopy(first, prompt: "Fix the badge") { _ in true })
        XCTAssertEqual(store.text, "")
        XCTAssertEqual(store.activeTab.attachments.map(\.isFailed), [true])
    }
}
