import Foundation

extension DemoWorld {
    /// An agent at work in api-gateway from the start, so what counts them (the projects
    /// list, the Watch's Working line) has one before any tab is opened. It works on
    /// until it's sent something (DemoApprovals.swift).
    mutating func seedAgentAtWork(nowMs: Int) {
        let minute = 60_000
        let began = nowMs - 12 * minute
        let id = DemoServer.agentAtWork
        let prompt = "Rate limit the search endpoint to 60 requests a minute"
        let said = "I'll add a token bucket per API key in front of `/search`, then cover it with tests."
        let dot = "\u{1B}[38;5;114m⏺\u{1B}[0m"
        var term = Terminal(id: id, label: "Rate limiting", project: "api-gateway", cli: "claude",
                            buffer: "\u{1B}[1m>\u{1B}[0m \(prompt)\r\n\r\n"
                                + "\u{1B}[38;5;153m⏺\u{1B}[0m \(said)\r\n\r\n"
                                + "\(dot) \u{1B}[1mBash\u{1B}[0m(go test -race ./...)\r\n"
                                + "  \u{1B}[2m⎿  312 passed (1m 12s)\u{1B}[0m\r\n\r\n"
                                + "\(dot) \u{1B}[1mBash\u{1B}[0m(go test ./internal/ratelimit/...)\r\n"
                                + "  \u{1B}[2m⎿  Running…\u{1B}[0m\r\n\r\n")
        term.scriptStarted = true
        term.scriptFinished = true
        terminals["api-gateway"] = [term]
        conversations[id] = [
            ["id": "\(id)/traffic", "kind": "prompt", "text": DemoServer.trafficPrompt, "images": 3,
             "at": began - 30 * minute],
            ["id": "\(id)/routes", "kind": "text", "text": DemoServer.trafficAnswer, "at": began - 29 * minute],
            ["id": "\(id)/limit", "kind": "prompt", "text": prompt, "at": began],
            ["id": "\(id)/said", "kind": "text", "text": said, "at": began + 9_000],
            ["id": "\(id)/bucket", "kind": "tool", "what": "edit", "verb": "Created", "subject": "bucket.go",
             "path": "internal/ratelimit/bucket.go", "code": true, "added": 64, "state": "done",
             "at": began + 3 * minute],
            ["id": "\(id)/race", "kind": "tool", "what": "run", "verb": "Ran", "subject": "go test -race ./...",
             "code": true, "state": "done", "note": "312 passed", "took": 72, "at": began + 6 * minute],
            ["id": "\(id)/todos", "kind": "tool", "what": "other", "verb": "Updated the to-do list", "subject": "",
             "state": "done", "todos": DemoServer.limiterTodos, "at": began + 8 * minute],
            ["id": "\(id)/go-test", "kind": "tool", "what": "run", "verb": "Running", "past": "Ran",
             "subject": "go test ./internal/ratelimit/...", "code": true, "state": "running",
             "at": nowMs - 26_000, "began": nowMs - 20_000],
        ]
        if let idx = projectIndex("api-gateway") {
            projects[idx].status = [
                Status(key: "claude_code_\(id)", value: "Running", priority: 10, timestamp: began,
                       paneID: id, turnStart: began),
            ]
        }
    }
}

/// What that agent was asked before, what its steps hold, and the pictures sent with its
/// first prompt.
extension DemoServer {
    static let agentAtWork = "demo-api-gateway-claude"

    static let trafficPrompt = "These load late when the gateway is busy. Which routes should we limit first?"

    static let trafficAnswer = """
    Search, by far. Over the last three days:

    | Route | Requests a minute | Share | Slowest 1% |
    | --- | ---: | ---: | ---: |
    | `GET /search` | 4,180 | 62% | 1,900 ms |
    | `GET /cart` | 1,350 | 20% | 240 ms |
    | `GET /orders` | 890 | 13% | 310 ms |
    | `POST /login` | 340 | 5% | 180 ms |

    At 60 requests a minute for each key, `/search` loses about half of its load and nobody who types a search notices.
    """

    static let limiterTodos: [[String: Any]] = [
        ("Measure what search takes today", "done"), ("Write the token bucket", "done"),
        ("Run every test with the race detector", "done"), ("Test the bucket on its own", "active"),
        ("Keep each key's limit in the database", "pending"), ("Ask the bucket before search runs", "pending"),
        ("Answer 429 with Retry-After", "pending"), ("Count what was turned away", "pending"),
        ("Document the limit for API clients", "pending"),
    ].map { ["text": $0.0, "state": $0.1] }

    /// The race detector's run prints more than a step's parts hold.
    static func atWorkParts(_ name: String, whole: Bool) -> [[String: Any]] {
        switch name {
        case "bucket":
            return [["label": "File", "style": "code", "text": "internal/ratelimit/bucket.go"],
                    ["label": "Contents", "style": "code", "text": "package ratelimit\n\n// Bucket lets a key through until its tokens run out.\ntype Bucket struct {\n\tlimit  int\n\tevery  time.Duration\n\ttokens map[string]int\n}\n\nfunc (b *Bucket) Allow(key string) bool {\n\tif b.tokens[key] == 0 {\n\t\treturn false\n\t}\n\tb.tokens[key]--\n\treturn true\n}"]]
        case "race":
            let all = (1...312).map { "--- PASS: TestGateway/case_\($0) (0.02s)" }
                + ["PASS", "ok  \tapi-gateway/internal\t68.214s"]
            let command: [String: Any] = ["label": "Command", "style": "code", "text": "go test -race ./..."]
            if whole { return [command, ["label": "Output", "style": "code", "text": all.joined(separator: "\n")]] }
            let left = all.dropLast(8).joined(separator: "\n").count + 1
            return [command, ["label": "Output", "style": "code", "text": "…\n" + all.suffix(8).joined(separator: "\n"),
                              "earlier": left]]
        case "go-test":
            return [["label": "Command", "style": "code", "text": "go test ./internal/ratelimit/..."]]
        default:
            return []
        }
    }

    func registerConversationImageHandler() {
        register("conversationImage") { [weak self] o in
            let id = o["id"] as? String ?? "", index = o["index"] as? Int ?? 0
            var reply: [String: Any] = ["t": "conversationImage", "id": id, "reqId": o["reqId"] ?? ""]
            if o["item"] as? String == "\(Self.agentAtWork)/traffic", let picture = Self.trafficPicture(index) {
                reply["ok"] = true
                reply["mime"] = picture.mime
                reply["data"] = picture.data.base64EncodedString()
            } else {
                reply["ok"] = false
                reply["error"] = "The image is no longer on this Mac."
            }
            self?.pushAfter(0.25, reply)
        }
    }

    private static func trafficPicture(_ index: Int) -> (mime: String, data: Data)? {
        switch index {
        case 0: return ("image/png", demoSummaryCardPNG())
        case 1: return DemoPictures.cartIconNow.map { ("image/png", $0) }
        case 2: return answerVideoFile(answerVideoStillPath).map { ("image/jpeg", $0) }
        default: return nil
        }
    }
}
