import Foundation

private let reset = "\u{1B}[0m"
private let bold = "\u{1B}[1m"
private let dim = "\u{1B}[2m"
private let textDot = "\u{1B}[38;5;153m⏺\u{1B}[0m"
private let toolDot = "\u{1B}[38;5;114m⏺\u{1B}[0m"

extension DemoWorld {
    /// What a tab's agent waits for a yes to.
    enum Approval {
        case migrate, route
        /// A plan for `prompt`, with what was asked of it since.
        case plan(prompt: String, asked: [String])
    }
}

/// The agent at work in api-gateway, sent its first message: it goes on to a command and
/// an edit that each need a yes, "1 of 2" and "2 of 2", next to a command that doesn't,
/// and once both are answered it says what it did.
extension DemoServer {
    /// Takes `prompt` as that message, when it is.
    func demoAsksApproval(_ id: String, _ prompt: String) -> Bool {
        guard !prompt.isEmpty, Self.videoReply(prompt) == nil, let term = demoTerminal(id),
              world.conversations[id]?.last?["id"] as? String == "\(id)/go-test",
              id == Self.agentAtWork else { return false }
        demoConversationChange(id, "go-test", ["state": "done", "verb": "Ran", "note": "14 passed"])
        demoConversationPrompt(id, prompt)
        updateTerminal(id) { $0.responding = true }
        demoSetAgentStatus(project: term.project, entries: [statusEntry(id, "Running", 10)], keepingOthers: true)
        emit(id, "\r\n")
        demoGoesOn(id, after: 1.1) { server in
            let said = "The limiter holds in every test. What's left is its table and the route."
            server.demoConversationText(id, said)
            for step in Self.approvalSteps { server.demoConversationAdd(id, step.item, name: step.name) }
            server.emit(id, "\(textDot) \(said)\r\n\r\n"
                + "\(toolDot) \(bold)Bash\(reset)(go vet ./...)\r\n  \(dim)⎿  Running…\(reset)\r\n\r\n"
                + "\(toolDot) \(bold)Bash\(reset)(go run ./cmd/migrate up)\r\n  \(dim)⎿  Waiting…\(reset)\r\n\r\n"
                + "\(toolDot) \(bold)Update\(reset)(internal/routes.go)\r\n  \(dim)⎿  Waiting…\(reset)\r\n\r\n")
            server.demoWaits(id, for: .migrate)
        }
        return true
    }

    /// Answers what the tab's agent waits for with `option`, and `said` when words go with it.
    func demoApprove(_ id: String, _ approval: DemoWorld.Approval, option: String, said: String = "",
                     approve: Bool = false) {
        guard let term = demoTerminal(id) else { return }
        world.approvals[id] = nil
        updateTerminal(id) { $0.responding = true }
        demoSetAgentStatus(project: term.project, entries: [statusEntry(id, "Running", 10)], keepingOthers: true)
        let yes = option != "3"
        let denied: [String: Any] = ["state": "failed", "note": said.isEmpty ? "denied" : "denied · \(said)"]
        switch approval {
        case .migrate:
            demoConversationChange(id, "migrate", yes ? ["began": Int(Date().timeIntervalSince1970 * 1000)]
                : denied.merging(["verb": "Ran"]) { _, new in new })
            demoGoesOn(id, after: 0.9) { $0.demoWaits(id, for: .route) }
        case .route:
            demoConversationChange(id, "route", (yes ? ["state": "done"] : denied)
                .merging(["verb": "Edited"]) { _, new in new })
            demoGoesOn(id, after: 3) { $0.demoLimited(id) }
        case .plan(let prompt, let asked):
            demoAnswerPlan(id, prompt: prompt, asked: asked, option: option, said: said, approve: approve)
        }
    }

    /// Both answered: what still ran ends, and the agent says how it went.
    private func demoLimited(_ id: String) {
        let steps = (world.conversations[id] ?? []).filter { step in
            Self.approvalSteps.contains { step["id"] as? String == "\(id)/\($0.name)" }
        }
        for step in steps where step["state"] as? String == "running" {
            demoConversationChange(id, String((step["id"] as? String ?? "").dropFirst(id.count + 1)),
                                   ["state": "done", "verb": "Ran"])
        }
        demoEndTurn(id, saying: steps.contains { $0["state"] as? String == "failed" }
            ? "I left that out, so search isn't limited yet. Tell me how you'd like it done." : Self.limitedReport)
    }

    /// The agent's turn ends with `said`, and it takes what waited in its queue.
    func demoEndTurn(_ id: String, saying said: String) {
        guard let project = demoTerminal(id)?.project else { return }
        demoConversationText(id, said)
        demoRecordAnswer(id, ansi: "\(textDot) \(said)")
        updateTerminal(id) { $0.responding = false }
        demoSetAgentStatus(project: project, entries: [statusEntry(id, "Done", 20)], keepingOthers: true)
        emit(id, "\(textDot) \(said.replacingOccurrences(of: "\n", with: "\r\n  "))\r\n\r\n\(bold)>\(reset) ")
        flushQueuedClaude(id)
    }

    /// The agent waits for a yes to `approval`.
    func demoWaits(_ id: String, for approval: DemoWorld.Approval) {
        guard let project = demoTerminal(id)?.project else { return }
        world.approvals[id] = approval
        demoSetAgentStatus(project: project, entries: [statusEntry(id, "Waiting", 30)], keepingOthers: true)
    }

    /// `next`, unless the tab closed or its turn was stopped meanwhile.
    func demoGoesOn(_ id: String, after seconds: Double, _ next: @escaping (DemoServer) -> Void) {
        let stops = demoTerminal(id)?.stops
        pushAfter(seconds) { [weak self] in
            guard let self, let term = self.demoTerminal(id), term.stops == stops ?? term.stops else { return nil }
            next(self)
            return nil
        }
    }

    // MARK: fixtures

    static let approvalSteps: [(name: String, item: [String: Any])] = [
        ("vet", ["kind": "tool", "what": "run", "verb": "Running", "past": "Ran", "subject": "go vet ./...",
                 "code": true, "state": "running"]),
        ("migrate", ["kind": "tool", "what": "run", "verb": "Running", "past": "Ran",
                     "subject": "go run ./cmd/migrate up", "code": true, "state": "running"]),
        ("route", ["kind": "tool", "what": "edit", "verb": "Editing", "past": "Edited", "subject": "routes.go",
                   "path": "internal/routes.go", "code": true, "added": 3, "removed": 1, "state": "running"]),
    ]

    static let approvalParts: [String: [[String: Any]]] = [
        "vet": [["label": "Command", "style": "code", "text": "go vet ./..."]],
        "migrate": [["label": "Command", "style": "code", "text": "go run ./cmd/migrate up"]],
        "route": [["label": "File", "style": "code", "text": "internal/routes.go"],
                  ["style": "diff", "text": "@@ -41,5 +41,7 @@ func Routes(r chi.Router, deps Deps) {\n \tr.Get(\"/orders\", deps.Orders.List)\n-\tr.Get(\"/search\", deps.Search.Query)\n+\tlimited := ratelimit.PerKey(deps.Limits, 60, time.Minute)\n+\t// Partner keys can have a limit of their own, kept with the key.\n+\tr.With(limited).Get(\"/search\", deps.Search.Query)\n \tr.Get(\"/cart\", deps.Cart.Show)"]],
    ]

    static func approvalDialog(_ approval: DemoWorld.Approval) -> AgentDialog {
        let no = AgentDialogOption(key: "3", label: "No", description: "", typed: false, amends: true)
        let yes = AgentDialogOption(key: "1", label: "Yes", description: "", typed: false, selected: true, amends: true)
        switch approval {
        case .migrate:
            return AgentDialog(
                id: "demo-approve-migrate", question: "Do you want to proceed?",
                details: ["Bash command", "Create the table that keeps each key's limit", "go run ./cmd/migrate up"],
                options: [yes, AgentDialogOption(key: "2", label: "Yes, and don't ask again for: go run:*",
                                                 description: "", typed: false), no],
                place: "1 of 2")
        case .route:
            return AgentDialog(
                id: "demo-approve-route", question: "Do you want to make this edit to routes.go?",
                details: ["Edit file", "internal/routes.go"],
                options: [yes, AgentDialogOption(key: "2", label: "Yes, allow all edits during this session",
                                                 description: "", typed: false), no],
                place: "2 of 2")
        case .plan(_, let asked):
            return AgentDialog(
                id: "demo-approve-plan-\(asked.count + 1)", question: "Would you like to proceed?", details: [],
                options: [
                    AgentDialogOption(key: "1", label: "Yes, and auto-accept edits", description: "", typed: false,
                                      selected: true),
                    AgentDialogOption(key: "2", label: "Yes, manually approve edits", description: "", typed: false),
                    AgentDialogOption(key: "3", label: "Tell Claude what to change", description: "", typed: true,
                                      input: true, text: "", approves: true),
                ])
        }
    }

    private static let limitedReport = """
    Search now takes 60 requests a minute for each API key, and the rest is turned away before it reaches the database.

    ## What changed

    - **internal/ratelimit/bucket.go** — a token bucket for each key, refilled every second
    - **internal/routes.go** — `/search` asks the bucket first
    - **migrations/0042_rate_limits.sql** — keeps each key's limit, so one can be raised on its own

    ## How it holds up

    I ran it for a minute at three rates:

    | Requests a minute | Answered | Turned away |
    | --- | ---: | ---: |
    | 30 | 30 | 0 |
    | 60 | 60 | 0 |
    | 600 | 60 | 540 |

    A request that's turned away gets a `429` with `Retry-After`, so a client knows when to come back.

    ## Before you ship it

    1. Run the migration on staging with `go run ./cmd/migrate up`
    2. Raise the limit for the partner keys you don't want held back
    3. Watch `ratelimit_refused_total` for a day

    Want me to limit `/cart` the same way?
    """
}
