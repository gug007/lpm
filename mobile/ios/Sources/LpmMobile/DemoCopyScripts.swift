import Foundation

/// The scripts a project's copies run, kept with the original as its YAML would
/// hold them (copy_scripts.rs). The sample repos bring none of their own, and
/// the demo Mac runs neither: it only remembers them.
extension DemoServer {
    func registerCopyScriptsHandlers() {
        for type in ["copyScripts", "setCopyScripts", "allowCopyScripts"] {
            register(type) { [weak self] o in
                guard let self else { return }
                let project = o["project"] as? String ?? ""
                guard let idx = self.world.projectIndex(self.world.originalName(of: project)) else {
                    self.push(["t": type, "project": project, "ok": false,
                               "error": "That project isn't available."])
                    return
                }
                if type == "setCopyScripts" {
                    self.world.projects[idx].copySetup = demoScript(o["setup"])
                    self.world.projects[idx].copyCleanup = demoScript(o["cleanup"])
                }
                let original = self.world.projects[idx]
                self.push(["t": type, "project": project, "ok": true, "scripts": [
                    "setup": ["command": original.copySetup, "repo": "", "held": false] as [String: Any],
                    "cleanup": ["command": original.copyCleanup, "repo": "", "held": false] as [String: Any],
                ]])
            }
        }
    }
}

private func demoScript(_ raw: Any?) -> String {
    (raw as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
}
