import Foundation

/// The other computer Demo Mode's Mac connects to: a Mac mini that went to sleep.
/// It keeps its place in the list with the projects last seen on it, and Wake is
/// tried without reaching it.
extension DemoServer {
    static let macMiniSlug = "demo-mini"

    func registerMachinesHandlers() {
        register("machines") { [weak self] _ in
            guard let self else { return }
            // Told once as it was before it slept, so the app has something it last saw.
            if !self.world.macMiniSeen {
                self.world.macMiniSeen = true
                self.push(self.machinesPayload(awake: true))
            }
            self.push(self.machinesPayload())
        }
        register("machineStep") { [weak self] o in
            guard let self, o["slug"] as? String == Self.macMiniSlug, o["step"] as? String == "wake",
                  self.world.macMiniTrouble["step"] != nil else { return }
            self.world.macMiniTrouble = ["text": "Waking it…", "tone": "pending"]
            self.push(self.machinesPayload())
            self.pushAfter(6) { [weak self] in
                guard let self else { return nil }
                self.world.macMiniTrouble = ["text": "Didn't wake", "tone": "error", "step": "wake"]
                return self.machinesPayload()
            }
        }
    }

    private func machinesPayload(awake: Bool = false) -> [String: Any] {
        var mini: [String: Any] = ["slug": Self.macMiniSlug, "name": "Mac mini", "platform": "macos", "serverId": "",
                                   "state": awake ? "update" : "offline"]
        if awake {
            mini["projects"] = ["photo-sorter", "home-lab"].map { ["name": $0, "label": $0, "running": false] }
        } else {
            mini["trouble"] = world.macMiniTrouble
        }
        return ["t": "machines", "machines": [mini]]
    }
}
