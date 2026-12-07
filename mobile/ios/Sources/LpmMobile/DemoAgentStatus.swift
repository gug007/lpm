import Foundation

/// Demo Mode's `agentStatus`: what Claude Code's /status says in a sample tab, as
/// the Mac reads it off the terminal (remote/agent_status.rs).
extension DemoServer {
    func registerAgentStatusHandlers() {
        register("agentStatus") { [weak self] o in
            let project = o["project"] as? String ?? ""
            let groups: [[String: Any]] = [
                ["rows": [
                    ["label": "Version", "value": "2.1.232"],
                    ["label": "Session ID", "value": "8f1c2d3e-4b5a-4c69-9d7e-0a1b2c3d4e5f"],
                    ["label": "cwd", "value": "~/Projects/\(project)"],
                    ["label": "Login method", "value": "Claude Max account"],
                ]],
                ["rows": [
                    ["label": "Model", "value": "fable (claude-fable-5-2)"],
                    ["label": "MCP servers", "value": "None"],
                    ["label": "Setting sources", "value": "User settings, Project settings"],
                ]],
            ]
            self?.pushAfter(0.8, ["t": "agentStatus", "ok": true, "groups": groups, "reqId": o["reqId"] ?? ""])
        }
    }
}
