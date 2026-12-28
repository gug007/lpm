import Foundation

/// Demo Mode's copies being set up, and merging one into the project it was made from.
/// The demo Mac runs no script: it prints what one would and is through a little later.
extension DemoServer {
    static let demoSetupLines = ["Creating database shop_copy…", "Running 14 migrations", "Seeding 3 users, 40 orders", "Done."]

    func registerCopyWorkHandlers() {
        register("copySetupOutput") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let output: Any = self.world.project(named: project)?.setup == nil
                ? NSNull() : (self.world.setupOutput[project] ?? "")
            self.push(["t": "copySetupOutput", "project": project, "ok": true, "output": output])
        }
        register("stopCopySetup") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            self.push(["t": "stopCopySetup", "project": project, "ok": true])
            self.demoEndSetup(project)
        }
        register("copyMerge") { [weak self] o in
            guard let self, let project = o["project"] as? String, let merge = self.world.copyMerge(project) else { return }
            self.push(["t": "copyMerge", "project": project, "ok": true, "merge": merge])
        }
        register("copyMergeInto") { [weak self] o in
            guard let self, let project = o["project"] as? String, let merge = self.world.copyMerge(project),
                  let original = self.world.project(named: project)?.parentName else { return }
            self.world.git[original]?.ahead += merge["commits"] as? Int ?? 0
            self.world.copyMerged[project] = self.world.git[project]?.ahead ?? 0
            self.pushAfter(0.6) { ["t": "copyMergeInto", "project": project, "ok": true] }
        }
    }

    /// Runs the original's setup script in a new copy, if it has one.
    func demoSetUp(_ copy: String) {
        guard let idx = world.projectIndex(copy),
              let command = world.project(named: world.originalName(of: copy))?.copySetup, !command.isEmpty else { return }
        world.projects[idx].setup = (command, Int(Date().timeIntervalSince1970 * 1000))
        world.setupOutput[copy] = "$ \(command)"
        for (i, line) in Self.demoSetupLines.enumerated() {
            pushAfter(3 * Double(i + 1)) { [weak self] in
                guard let self, self.world.project(named: copy)?.setup != nil else { return nil }
                self.world.setupOutput[copy, default: ""] += "\n\(line)"
                return ["t": "copySetupMore", "project": copy]
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in self?.demoEndSetup(copy) }
    }

    private func demoEndSetup(_ copy: String) {
        guard let idx = world.projectIndex(copy), world.projects[idx].setup != nil else { return }
        world.projects[idx].setup = nil
        world.setupOutput[copy] = nil
        push(["t": "projects-changed"])
    }
}

extension DemoWorld {
    /// The commits a copy has that the project it was made from doesn't.
    func commitsOnlyIn(_ copy: Project, _ repo: GitRepo) -> Int {
        let original = git[copy.parentName]
        let there = original?.branch == repo.branch ? original?.ahead ?? 0 : 0
        return max(0, repo.ahead - max(there, copyMerged[copy.name] ?? 0))
    }

    func copyMerge(_ name: String) -> [String: Any]? {
        guard let copy = project(named: name), !copy.parentName.isEmpty, let repo = git[name], repo.isRepo,
              let original = git[copy.parentName] else { return nil }
        return ["into": original.branch, "commits": commitsOnlyIn(copy, repo),
                "uncommitted": repo.files.count, "open": original.merge != nil]
    }
}
