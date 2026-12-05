import Foundation

/// Demo handler for `chatSearch`: the words found in what was asked and answered
/// in a project's Claude Code and Codex conversations, as the Mac reads them.
extension DemoServer {
    func registerChatSearchHandler() {
        register("chatSearch") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let query = o["query"] as? String ?? ""
            guard self.world.project(named: project)?.isRemote != true else {
                self.push(["t": "chatSearch", "project": project, "query": query, "ok": false,
                           "error": "Conversations of an SSH project live on its host."])
                return
            }
            let words = query.trimmingCharacters(in: .whitespacesAndNewlines)
            let read = Self.demoSessions(project).filter { $0.provider == "claude" || $0.provider == "codex" }
            let chats: [[String: Any]] = words.count < 2 ? [] : read.compactMap { session in
                let found = Self.demoSaid(session).compactMap { Self.demoPlace($0.0, $0.1, words) }.prefix(3)
                guard !found.isEmpty else { return nil }
                return ["session": self.sessionRow(session, project: project), "found": Array(found)]
            }
            self.pushAfter(0.6, ["t": "chatSearch", "project": project, "query": query, "ok": true,
                                 "chats": chats, "searched": words.count < 2 ? 0 : read.count, "more": false])
        }
    }

    /// The words around `words` in `text`: 60 characters before and 120 after at most.
    private static func demoPlace(_ saidBy: String, _ text: String, _ words: String) -> [String: Any]? {
        guard let range = text.range(of: words, options: .caseInsensitive) else { return nil }
        var before = String(text[..<range.lowerBound])
        if before.count > 60 {
            let kept = String(before.suffix(60))
            if let space = kept.firstIndex(of: " "), kept.distance(from: kept.startIndex, to: space) < 16 {
                before = "…" + kept[kept.index(after: space)...]
            } else {
                before = "…" + kept
            }
        }
        var after = String(text[range.upperBound...])
        if after.count > 120 {
            after = String(after.prefix(120))
            while after.last == " " { after.removeLast() }
            after += "…"
        }
        return ["saidBy": saidBy, "before": before, "found": String(text[range]), "after": after]
    }

    /// What was asked, then what the agent answered, in a demo conversation.
    private static func demoSaid(_ session: DemoSession) -> [(String, String)] {
        let opening = session.preview.isEmpty ? [] : [("prompt", session.preview)]
        return opening + (demoReplies[session.sessionId] ?? [])
    }

    private static let demoReplies: [String: [(String, String)]] = [
        "7c1e4f2a-tax": [
            ("reply", "The coupon came off after tax, so the total was rounded twice. It now rounds once, after the coupon, and the cart tests cover a coupon with tax."),
        ],
        "b93d0e51-applepay": [
            ("reply", "Apple Pay shows in the payment step when the applePay flag is on and the browser supports it, and the card form stays as the fallback."),
        ],
        "019a6c2e-zustand": [
            ("reply", "The cart badge reads from the Zustand store now, so it updates as soon as an item is added or a coupon changes the total."),
        ],
        "e4a7f6c3-node22": [
            ("prompt", "CI fails on Node 22 with a fetch error in the coupon tests"),
            ("reply", "Node 22 ships its own fetch, which skipped the test mock. The coupon tests now stub the global fetch, and CI passes on Node 20 and 22."),
        ],
        "019a2b71-coupons": [
            ("reply", "Added Playwright tests for applying, stacking and removing coupons, and one for an expired coupon that should show an error."),
        ],
    ]
}
