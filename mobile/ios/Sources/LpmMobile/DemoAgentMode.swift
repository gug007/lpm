import Foundation

/// Demo Mode's permission modes: the ones a new tab can start in, the one each Claude
/// tab is in, and switching it (`setAgentMode`).
extension DemoServer {
    func registerModeHandlers() {
        register("setAgentMode") { [weak self] o in
            guard let self else { return }
            let id = o["terminalId"] as? String ?? "", mode = o["mode"] as? String ?? ""
            var reply: [String: Any] = ["t": "setAgentMode", "reqId": o["reqId"] ?? ""]
            if Self.modes.contains(where: { $0.value == mode }), self.demoTerminal(id)?.cli == "claude" {
                self.updateTerminal(id) { $0.mode = mode }
                reply["ok"] = true
                reply["mode"] = self.demoMode(id)
            } else {
                reply["ok"] = false
                reply["error"] = "Claude Code isn't running in this tab."
            }
            self.pushAfter(0.4, reply)
        }
    }

    /// The mode a tab's chat shows; only Claude Code's says one.
    func demoMode(_ id: String) -> [String: Any]? {
        guard let term = demoTerminal(id), term.cli == "claude",
              let now = Self.modes.first(where: { $0.value == term.mode }) else { return nil }
        return ["value": now.value, "label": now.label, "choices": Self.modes.map { ["value": $0.value, "label": $0.label] }]
    }

    static let demoLaunchModes: [[String: Any]] = [
        ["value": "", "label": "Default"], ["value": "plan", "label": "Plan First"],
        ["value": "acceptEdits", "label": "Accept Edits"],
    ]

    private static let modes = [(value: "default", label: "Ask First"), (value: "acceptEdits", label: "Accept Edits"),
                                (value: "plan", label: "Plan First")]
}
