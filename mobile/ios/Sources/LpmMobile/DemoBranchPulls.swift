import Foundation

/// Demo answers for the Switch Branch sheet's pull requests: storefront's open one, the
/// merged one behind fix/cart-badge, and any opened from the phone. Mirrored in the
/// Android demo.
extension DemoServer {
    func registerBranchPullsHandlers() {
        register("gitBranchPulls") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.pushAfter(0.5) { [weak self] in
                ["t": "gitBranchPulls", "project": project, "ok": true, "pulls": self?.demoBranchPulls(project) ?? []]
            }
        }
    }

    private func demoBranchPulls(_ project: String) -> [[String: Any]] {
        let merged = world.ciMerged.contains(project)
        var pulls: [[String: Any]] = []
        if let pr = world.ciCreated[project] {
            pulls.append(pull(pullRequestNumber(pr.url) ?? 42, of: pr.branch, title: pr.title, url: pr.url,
                              merged: merged))
        }
        if project == "storefront" {
            let own = "https://github.com/example/storefront/pull"
            pulls.append(pull(42, of: "feat/checkout-redesign", title: "Two-step checkout flow", url: "\(own)/42",
                              merged: merged && world.ciCreated[project] == nil))
            pulls.append(pull(408, of: "fix/cart-badge", title: "Fix cart badge count", url: "\(own)/408", merged: true))
        }
        return pulls
    }

    private func pull(_ number: Int, of branch: String, title: String, url: String, merged: Bool) -> [String: Any] {
        ["branch": branch, "number": number, "url": url, "title": title, "isDraft": false,
         "state": merged ? "MERGED" : "OPEN", "others": [Int]()]
    }
}

extension DemoWorld.GitRepo {
    /// The checked-out branch's commits are on origin now.
    mutating func markPushed() {
        pushedByBranch[branch, default: 0] += ahead
        ahead = 0
        hasUpstream = true
        aheadByBranch[branch] = 0
    }
}
