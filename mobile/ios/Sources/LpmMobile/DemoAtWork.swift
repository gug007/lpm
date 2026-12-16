import Foundation

extension DemoWorld {
    /// An agent at work in api-gateway from the start, so what counts them (the projects
    /// list, the Watch's Working line) has one before any tab is opened. It works on
    /// until it's sent something.
    mutating func seedAgentAtWork(nowMs: Int) {
        let minute = 60_000
        let began = nowMs - 12 * minute
        let id = "demo-api-gateway-claude"
        let prompt = "Rate limit the search endpoint to 60 requests a minute"
        let said = "I'll add a token bucket per API key in front of `/search`, then cover it with tests."
        var term = Terminal(id: id, label: "Rate limiting", project: "api-gateway", cli: "claude",
                            buffer: "\u{1B}[1m>\u{1B}[0m \(prompt)\r\n\r\n"
                                + "\u{1B}[38;5;153m⏺\u{1B}[0m \(said)\r\n\r\n"
                                + "\u{1B}[38;5;114m⏺\u{1B}[0m \u{1B}[1mBash\u{1B}[0m(go test ./internal/ratelimit/...)\r\n"
                                + "  \u{1B}[2m⎿  Running…\u{1B}[0m\r\n\r\n")
        term.scriptStarted = true
        term.scriptFinished = true
        terminals["api-gateway"] = [term]
        conversations[id] = [
            ["id": "\(id)/0", "kind": "prompt", "text": prompt, "at": began],
            ["id": "\(id)/1", "kind": "text", "text": said, "at": began + 9_000],
            ["id": "\(id)/2", "kind": "tool", "what": "run", "verb": "Running", "past": "Ran",
             "subject": "go test ./internal/ratelimit/...", "code": true, "state": "running",
             "at": nowMs - 20_000],
        ]
        if let idx = projectIndex("api-gateway") {
            projects[idx].status = [
                Status(key: "claude_code_\(id)", value: "Running", priority: 10, timestamp: began,
                       paneID: id, turnStart: began),
            ]
        }
    }
}
