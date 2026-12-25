import Foundation

/// Demo Mode's merged copies: any whose pull request was merged from this phone.
extension DemoServer {
    func registerMergedCopiesHandlers() {
        register("mergedCopies") { [weak self] _ in
            guard let self else { return }
            let copies: [[String: Any]] = self.world.projects.compactMap { p in
                guard !p.parentName.isEmpty, self.world.ciMerged.contains(p.name),
                      self.world.git[p.name]?.ahead ?? 0 == 0 else { return nil }
                return ["project": p.name, "number": 42, "title": self.world.ciCreated[p.name]?.title ?? "",
                        "clean": self.world.git[p.name].map { $0.isRepo && $0.files.isEmpty } ?? true]
            }
            self.push(["t": "mergedCopies", "copies": copies])
        }
    }
}

extension DemoWorld {
    /// What a copy has that neither its original nor origin does, as the Mac counts it.
    /// Its merged pull request was squashed, so the commit it holds is on no branch there.
    func onlyHere(_ project: String, _ repo: GitRepo) -> [String: Any]? {
        guard repo.isRepo, let copy = self.project(named: project), !copy.parentName.isEmpty else { return nil }
        let original = git[copy.parentName]
        let there = original?.branch == repo.branch ? original?.ahead ?? 0 : 0
        let commits = max(0, repo.ahead - there) + (ciMerged.contains(project) ? 1 : 0)
        return ["commits": commits, "offHead": 0, "stashes": 0, "head": "5d1f0a7c3e9b2d4f6a8c0e1b3d5f7a9c2e4b6d80"]
    }
}
