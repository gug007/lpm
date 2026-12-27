import Foundation

private let reset = "\u{1B}[0m"
private let bold = "\u{1B}[1m"
private let textDot = "\u{1B}[38;5;153m⏺\u{1B}[0m"

/// Plan First in Demo Mode: Claude puts up a plan for the task its tab was opened with
/// and waits for a yes. What it's told to change goes into the plan it puts up next.
extension DemoServer {
    func demoPutUpPlan(_ id: String, prompt: String, asked: [String] = [], after seconds: Double) {
        demoGoesOn(id, after: seconds) { server in
            let plan = Self.planFor(prompt, asked: asked)
            server.demoConversationAdd(id, ["kind": "tool", "what": "other", "verb": "Proposing a plan",
                                            "past": "Proposed a plan", "subject": "", "state": "running",
                                            "plan": plan], name: "plan-\(asked.count + 1)")
            server.emit(id, "\(textDot) \(bold)Plan\(reset)\r\n\r\n  "
                + plan.replacingOccurrences(of: "\n", with: "\r\n  ") + "\r\n\r\n")
            server.demoWaits(id, for: .plan(prompt: prompt, asked: asked))
        }
    }

    func demoAnswerPlan(_ id: String, prompt: String, asked: [String], option: String, said: String, approve: Bool) {
        let name = "plan-\(asked.count + 1)"
        guard option != "3" || approve else {
            demoConversationChange(id, name, ["state": "failed", "verb": "Proposed a plan",
                                              "note": said.isEmpty ? "denied" : "denied · \(said)"])
            return demoPutUpPlan(id, prompt: prompt, asked: asked + [said], after: 1.5)
        }
        updateTerminal(id) { $0.mode = option == "2" ? "default" : "acceptEdits" }
        demoConversationChange(id, name, ["state": "done", "verb": "Proposed a plan"])
        demoGoesOn(id, after: 1.1) { $0.demoEndTurn(id, saying: "I'll go by the plan, tests first.") }
    }

    private static func planFor(_ prompt: String, asked: [String]) -> String {
        let steps = ["Read the code it touches, and its tests", "Write tests for what it should do",
                     "Make the change, behind the interface that's there", "Run the whole test suite"] + asked
        return "# \(prompt)\n\n"
            + steps.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
            + "\n\n## What stays as it is\n\n- The public API and its defaults\n- The database schema\n\n"
            + "## How I'll check it\n\n- Every test passes, the new ones too\n- One run through it by hand"
    }
}
