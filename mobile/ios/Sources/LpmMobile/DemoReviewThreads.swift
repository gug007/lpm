import Foundation

/// One review comment still open on storefront's pull request, and its replies.
struct DemoReviewThread {
    let id: String
    let path: String
    let line: Int
    var comments: [(author: String, body: String, createdAt: String)]

    var wire: [String: Any] {
        ["id": id, "path": path, "line": line, "outdated": false,
         "url": "\(DemoServer.threadsPrUrl)#discussion_\(id)",
         "comments": comments.map { ["author": $0.author, "body": $0.body, "createdAt": $0.createdAt] }]
    }

    /// Long enough to be cut until Show more opens it.
    static let doubleTap = "Disable the button while the payment intent is being created, or a double tap charges twice. "
        + "We saw this on the old checkout too: the second request got through before the first one answered, "
        + "and support had to refund both. Keep it disabled until the intent comes back or fails, "
        + "and show a spinner in it so it doesn't look stuck."

    /// The two line comments the review on storefront's pull request left.
    static let seed = [
        DemoReviewThread(id: "r4201", path: "components/CheckoutForm.tsx", line: 42, comments: [
            ("samlee", doubleTap, "2026-11-18T09:12:01Z"),
        ]),
        DemoReviewThread(id: "r4202", path: "lib/payments.ts", line: 18, comments: [
            ("samlee", "This swallows the error. Return it so the form can show it.", "2026-11-18T09:12:02Z"),
        ]),
    ]
}

/// Demo answers for the review comments still open on storefront's pull request:
/// listed, replied to as "you", and resolved. Mirrored in the Android demo.
extension DemoServer {
    static let threadsPrUrl = "https://github.com/example/storefront/pull/42"

    func registerReviewThreadHandlers() {
        register("gitReviewThreads") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let number = o["number"] as? Int ?? 0
            var reply: [String: Any] = ["t": "gitReviewThreads", "project": project, "number": number]
            if project == "storefront", number == 42 {
                reply["ok"] = true
                reply["threads"] = self.world.reviewThreads.map(\.wire)
                reply["prompt"] = Self.threadsPrompt(self.world.reviewThreads)
            } else {
                reply["ok"] = false
                reply["error"] = "GitHub didn't find this pull request."
            }
            self.pushAfter(0.4, reply)
        }
        register("gitReviewReply") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let number = o["number"] as? Int ?? 0
            let thread = o["thread"] as? String ?? ""
            let body = (o["body"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            var reply: [String: Any] = ["t": "gitReviewReply", "project": project, "number": number,
                                        "thread": thread, "ok": true]
            if body.isEmpty {
                reply["ok"] = false
                reply["error"] = "Write a reply first."
            } else if let i = self.openThread(project, number, thread) {
                self.world.reviewThreads[i].comments.append(("you", body, self.isoNow()))
            } else {
                reply["ok"] = false
                reply["error"] = Self.threadGone
            }
            self.pushAfter(0.5, reply)
        }
        register("gitReviewResolve") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let number = o["number"] as? Int ?? 0
            let thread = o["thread"] as? String ?? ""
            var reply: [String: Any] = ["t": "gitReviewResolve", "project": project, "number": number,
                                        "thread": thread, "ok": true]
            if let i = self.openThread(project, number, thread) {
                self.world.reviewThreads.remove(at: i)
            } else {
                reply["ok"] = false
                reply["error"] = Self.threadGone
            }
            self.pushAfter(0.5, reply)
        }
    }

    private static let threadGone = "This comment isn't open on GitHub anymore."

    private func openThread(_ project: String, _ number: Int, _ id: String) -> Int? {
        guard project == "storefront", number == 42 else { return nil }
        return world.reviewThreads.firstIndex { $0.id == id }
    }

    /// Written as review_threads.rs writes it for an agent.
    private static func threadsPrompt(_ threads: [DemoReviewThread]) -> String {
        guard !threads.isEmpty else { return "" }
        let noun = threads.count == 1 ? "review comment is" : "review comments are"
        var out = ["\(threads.count) \(noun) still open on pull request #42 (\(threadsPrUrl)). Make the changes they "
            + "ask for, or tell me why one shouldn't be made. Leave replying and resolving to me."]
        for (i, thread) in threads.enumerated() {
            out.append("")
            out.append("\(i + 1). \(thread.path):\(thread.line)")
            for comment in thread.comments {
                out.append("   \(comment.author): \(comment.body.replacingOccurrences(of: "\n", with: "\n   "))")
            }
        }
        return out.joined(separator: "\n")
    }
}
