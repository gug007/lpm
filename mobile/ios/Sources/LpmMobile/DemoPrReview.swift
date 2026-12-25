import Foundation

/// A pull request in storefront's repository asking for your review.
struct DemoWaitingPr {
    let number: Int
    let title: String
    let author: String
    let body: String
    let head: String
    var base = "main"
    let checks: String
    let files: [(path: String, status: String, diff: String)]
    let notes: [[String: Any]]
    let reviewers: [[String: Any]]
    var stack: [String: Any]?

    static let headSha = "9f2c41d7e8a3b6c5d4e1f0a9b8c7d6e5f4a3b2c1"

    var url: String { "https://github.com/example/storefront/pull/\(number)" }
    var additions: Int { files.reduce(0) { $0 + Self.count($1.diff, "+") } }
    var deletions: Int { files.reduce(0) { $0 + Self.count($1.diff, "-") } }

    static func count(_ diff: String, _ marker: Character) -> Int {
        diff.split(separator: "\n", omittingEmptySubsequences: false).filter { $0.first == marker }.count
    }

    var listed: [String: Any] {
        var o: [String: Any] = [
            "number": number, "title": title, "author": author, "additions": additions,
            "deletions": deletions, "changedFiles": files.count, "isDraft": false, "checks": checks]
        o["stack"] = stack
        return o
    }

    var details: [String: Any] {
        ["number": number, "title": title, "url": url, "body": body, "author": author, "additions": additions,
         "deletions": deletions, "changedFiles": files.count, "isDraft": false, "state": "OPEN",
         "headSha": Self.headSha, "base": base, "head": head,
         "checks": checks, "mine": false, "reviewers": reviewers]
    }

    var wireFiles: [[String: Any]] {
        files.map { f in
            ["path": f.path, "status": f.status, "additions": Self.count(f.diff, "+"),
             "deletions": Self.count(f.diff, "-"), "diff": f.diff, "binary": false, "truncated": false,
             "tooBig": false]
        }
    }

    static let seed = [
        DemoWaitingPr(
            number: 418, title: "Retry webhooks with backoff", author: "dana",
            body: "Failed webhook deliveries were dropped after one try. This retries them with exponential "
                + "backoff and jitter, up to five attempts, and only for rate limits and server errors.",
            head: "dana/webhook-retries", checks: "pass",
            files: [
                ("lib/webhooks/retry.ts", "added", """
                @@ -0,0 +1,12 @@
                +const MAX_ATTEMPTS = 5
                +const BASE_DELAY_MS = 500
                +
                +export function retryDelay(attempt: number): number {
                +  const backoff = BASE_DELAY_MS * 2 ** attempt
                +  return backoff + Math.random() * backoff
                +}
                +
                +export function shouldRetry(attempt: number, status: number): boolean {
                +  if (attempt >= MAX_ATTEMPTS) return false
                +  return status === 429 || status >= 500
                +}
                """),
                ("lib/webhooks/deliver.ts", "modified", """
                @@ -12,6 +12,8 @@ export async function deliver(hook: Webhook, event: Event) {
                   const body = JSON.stringify(event)
                -  const res = await fetch(hook.url, { method: "POST", body })
                -  if (!res.ok) {
                -    await markFailed(hook, event, res.status)
                -  }
                +  for (let attempt = 0; ; attempt++) {
                +    const res = await fetch(hook.url, { method: "POST", body })
                +    if (res.ok) return
                +    if (!shouldRetry(attempt, res.status)) return markFailed(hook, event, res.status)
                +    await sleep(retryDelay(attempt))
                +  }
                 }
                """),
                ("test/webhooks/retry.test.ts", "added", """
                @@ -0,0 +1,10 @@
                +import { shouldRetry } from "../../lib/webhooks/retry"
                +
                +test("retries rate limits and server errors", () => {
                +  expect(shouldRetry(0, 429)).toBe(true)
                +  expect(shouldRetry(0, 404)).toBe(false)
                +})
                +
                +test("gives up after five attempts", () => {
                +  expect(shouldRetry(5, 503)).toBe(false)
                +})
                """),
            ],
            notes: [
                ["kind": "comment", "author": "dana", "body": "Ready for a look. The jitter keeps retries from all landing at once.",
                 "state": "", "path": "", "createdAt": "2026-12-14T16:20:00Z"],
                ["kind": "review", "author": "samlee", "body": "Much simpler than the queue idea.",
                 "state": "APPROVED", "path": "", "createdAt": "2026-12-14T17:02:00Z"],
            ],
            reviewers: [["login": "you", "state": "waiting"], ["login": "samlee", "state": "approved"]],
            stack: ["place": 1, "of": 2, "base": "main"]),
        DemoWaitingPr(
            number: 423, title: "List failed webhooks in the admin", author: "dana",
            body: "With retries in, a webhook that still fails after five attempts is worth a look. This lists them.",
            head: "dana/failed-webhooks", base: "dana/webhook-retries", checks: "pass",
            files: [
                ("app/admin/webhooks/page.tsx", "added", """
                @@ -0,0 +1,6 @@
                +import { failedWebhooks } from "@/lib/webhooks/failed"
                +
                +export default async function Page() {
                +  const hooks = await failedWebhooks({ days: 7 })
                +  return <FailedWebhooks hooks={hooks} />
                +}
                """),
            ],
            notes: [],
            reviewers: [["login": "you", "state": "waiting"]],
            stack: ["place": 2, "of": 2, "on": 418, "base": "dana/webhook-retries"]),
        DemoWaitingPr(
            number: 421, title: "Cache product images at the edge", author: "samlee",
            body: "Product images were fetched again on every visit. This keeps them for a day.",
            head: "samlee/image-cache", checks: "pending",
            files: [
                ("next.config.ts", "modified", """
                @@ -4,4 +4,8 @@ const config: NextConfig = {
                   images: {
                     remotePatterns: [{ hostname: "cdn.example.com" }],
                +    minimumCacheTTL: 60 * 60 * 24,
                   },
                +  async headers() {
                +    return [{ source: "/_next/image", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] }]
                +  },
                 }
                """),
            ],
            notes: [],
            reviewers: [["login": "you", "state": "waiting"]]),
    ]
}

/// Demo answers for reviewing pull requests from the phone: storefront's three
/// waiting on you, one opened with its files and discussion, the review sent
/// back, and on its own #42, reviewers and Update Branch. Mirrored in the
/// Android demo.
extension DemoServer {
    func registerPrReviewHandlers() {
        register("prReviewRequests") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let prs = project == "storefront"
                ? DemoWaitingPr.seed.filter { self.world.prWaiting.contains($0.number) }.map(\.listed) : []
            self.pushAfter(0.5, ["t": "prReviewRequests", "project": project, "ok": true, "prs": prs])
        }
        register("prReview") { [weak self] o in
            guard let self else { return }
            let pr = self.waitingPr(o)
            var reply = self.prReply("prReview", o, found: pr != nil)
            if let pr {
                reply["pr"] = pr.details
                reply["discussion"] = ["number": pr.number, "title": pr.title, "url": pr.url, "body": pr.body,
                                       "notes": pr.notes]
            }
            self.pushAfter(0.4, reply)
        }
        register("prFiles") { [weak self] o in
            guard let self else { return }
            let pr = self.waitingPr(o)
            var reply = self.prReply("prFiles", o, found: pr != nil)
            if let pr {
                reply["files"] = pr.wireFiles
                reply["more"] = false
                reply["commit"] = DemoWaitingPr.headSha
            }
            self.pushAfter(0.5, reply)
        }
        register("prSubmitReview") { [weak self] o in
            guard let self else { return }
            let pr = self.waitingPr(o)
            var reply = self.prReply("prSubmitReview", o, found: pr != nil)
            let verdict = o["verdict"] as? String ?? ""
            let body = (o["body"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let notes = o["notes"] as? [[String: Any]] ?? []
            if let pr {
                if verdict == "changes", body.isEmpty {
                    reply = self.prReply("prSubmitReview", o, found: false, error: "Say what needs to change.")
                } else if verdict == "comment", body.isEmpty, notes.isEmpty {
                    reply = self.prReply("prSubmitReview", o, found: false,
                                         error: "Write a comment or leave a note on a line.")
                } else {
                    reply["verdict"] = verdict
                    self.world.prWaiting.removeAll { $0 == pr.number }
                }
            }
            self.pushAfter(0.8, reply)
        }
        register("prReviewers") { [weak self] o in
            guard let self else { return }
            var reply = self.prReply("prReviewers", o, found: self.ownPr(o))
            if self.ownPr(o) {
                reply["reviewers"] = ["requested": self.world.prReviewersAsked,
                                      "reviewed": [["login": "samlee", "state": "commented"]],
                                      "candidates": ["acme/web", "dana", "priya", "samlee"]]
            }
            self.pushAfter(0.4, reply)
        }
        register("prSetReviewers") { [weak self] o in
            guard let self else { return }
            if self.ownPr(o) {
                let remove = Set(o["remove"] as? [String] ?? [])
                var asked = self.world.prReviewersAsked.filter { !remove.contains($0) }
                for login in o["add"] as? [String] ?? [] where !asked.contains(login) { asked.append(login) }
                self.world.prReviewersAsked = asked
            }
            self.pushAfter(0.6, self.prReply("prSetReviewers", o, found: self.ownPr(o)))
        }
        register("prUpdateBranch") { [weak self] o in
            guard let self else { return }
            var reply = self.prReply("prUpdateBranch", o, found: self.ownPr(o))
            if self.ownPr(o) {
                let current = self.world.prBranchUpdated
                reply["upToDate"] = current
                reply["pulled"] = current ? NSNull() as Any : self.demoPulled("storefront")
                self.world.prBranchUpdated = true
            }
            self.pushAfter(1.2, reply)
        }
    }

    private func prReply(_ verb: String, _ o: [String: Any], found: Bool,
                         error: String = "GitHub couldn't find this pull request, or this account can't review it.")
        -> [String: Any] {
        var reply: [String: Any] = ["t": verb, "project": o["project"] as? String ?? "",
                                    "number": o["number"] as? Int ?? 0, "ok": found]
        if !found { reply["error"] = error }
        return reply
    }

    /// What the Mac says of pulling the updated branch: it leaves a folder with
    /// uncommitted changes or unpushed commits alone.
    private func demoPulled(_ project: String) -> String {
        guard let repo = world.git[project] else { return "failed" }
        if !repo.files.isEmpty { return "changes" }
        return repo.ahead > 0 ? "unpushed" : "here"
    }

    private func waitingPr(_ o: [String: Any]) -> DemoWaitingPr? {
        guard o["project"] as? String == "storefront", let number = o["number"] as? Int else { return nil }
        return DemoWaitingPr.seed.first { $0.number == number }
    }

    private func ownPr(_ o: [String: Any]) -> Bool {
        o["project"] as? String == "storefront" && o["number"] as? Int == 42
    }
}
