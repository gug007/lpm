import Foundation

/// Demo Mode's blog was cloned a moment ago: its packages and its .env are
/// missing until they're sorted out. Every other project has all it needs.
extension DemoServer {
    private static let packages = "packages:", env = "env:.env"

    func registerStartCheckHandlers() {
        register("startCheck") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            let service = o["service"] as? String ?? ""
            self.push(["t": "startCheck", "project": project, "profile": o["profile"] as? String ?? "",
                       "service": service, "items": service.isEmpty ? self.missing(project) : []])
        }
        register("startFix") { [weak self] o in
            guard let self, let project = o["project"] as? String, let id = o["id"] as? String else { return }
            var reply: [String: Any] = ["t": "startFix", "project": project,
                                        "profile": o["profile"] as? String ?? "", "id": id, "ok": true]
            if id == Self.env {
                self.world.startMissing.removeAll { $0 == id }
                self.world.fileEdits[project + "\n.env"] = "SITE_URL=http://localhost:4321\nCMS_TOKEN=\n"
                reply["open"] = ".env"
            } else {
                self.world.startFixing.insert(id)
                self.demoOpenTab(["typed": "npm install"], project: project)
                self.push(self.world.terminalsPayload(project))
                self.pushAfter(4) { [weak self] in
                    self?.world.startMissing.removeAll { $0 == id }
                    return nil
                }
            }
            reply["items"] = self.missing(project)
            self.push(reply)
        }
    }

    private func missing(_ project: String) -> [[String: Any]] {
        guard project == "blog" else { return [] }
        return world.startMissing.map { id in
            if id == Self.env {
                return ["id": id, "kind": "env", "title": "There's no .env file",
                        "detail": ".env.example is there to copy. Fill in your own values after.",
                        "action": "Create .env", "started": false]
            }
            return ["id": id, "kind": "packages", "title": "Packages aren't installed",
                    "detail": "dev needs them to run.", "action": "Install", "command": "npm install",
                    "started": world.startFixing.contains(id)]
        }
    }
}
