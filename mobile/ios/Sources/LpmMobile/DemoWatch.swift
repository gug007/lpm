import Foundation

/// The alerts the demo Mac would push about what waits on an answer, built as
/// the Mac builds them (PROTOCOL.md, Answering from a notification): a question
/// an agent asks, with its choices and text box, and an automation's question.
/// lpm Link on the Watch lists these in Demo Mode, where no push comes.
extension DemoServer {
    private static let maxChoices = 6
    private static let maxOptionChars = 80

    func demoWatchAlerts() -> [[String: Any]] {
        agentAlerts() + automationAlerts()
    }

    private func agentAlerts() -> [[String: Any]] {
        world.projects.flatMap { project in
            project.status.filter { $0.value == "Waiting" }.compactMap { status -> [String: Any]? in
                guard let dialog = demoQuestion(terminal: status.paneID, project: project.name),
                      let choices = Self.choices(dialog) else { return nil }
                return [
                    "serverId": Self.serverId, "project": project.name, "projectLabel": project.label,
                    "target": "terminal", "terminal": demoTerminal(status.paneID)?.label ?? "",
                    "terminalId": status.paneID, "status": "Waiting", "ts": status.timestamp, "key": status.key,
                    "actions": choices["inputKey"] == nil ? ["pick"] : ["pick", "input"], "dialog": choices,
                ]
            }
        }
    }

    /// A question one press answers: its plain choices and the box an answer can
    /// be written in. Nil for a form, a pick-many question or a long list.
    private static func choices(_ dialog: AgentDialog) -> [String: Any]? {
        guard dialog.tabs == nil, !dialog.options.contains(where: { $0.checked != nil }) else { return nil }
        let plain = dialog.options.filter { !$0.typed }
        guard !plain.isEmpty, plain.count <= maxChoices else { return nil }
        var out: [String: Any] = [
            "id": dialog.id, "question": dialog.question, "details": dialog.details,
            "choices": plain.map { option -> [String: Any] in
                var choice: [String: Any] = ["key": option.key, "label": option.label]
                if !option.description.isEmpty { choice["description"] = option.description }
                return choice
            },
        ]
        if let box = dialog.options.first(where: \.input) {
            out["inputKey"] = box.key
            out["input"] = box.label
        }
        return out
    }

    private func automationAlerts() -> [[String: Any]] {
        world.jobs.compactMap { job -> [String: Any]? in
            guard let open = world.openAsk(job), let ask = Self.ask(open) else { return nil }
            let at = (open["askedAt"] as? Int) ?? (open["at"] as? Int) ?? 0
            return [
                "serverId": Self.serverId, "project": job.project,
                "projectLabel": world.project(named: job.project)?.label ?? job.project,
                "target": "automation", "terminal": job.label, "automationId": job.id,
                "status": "Waiting for your answer · \(ask["text"] as? String ?? "")", "ts": at * 1000,
                "key": "automation:\(job.id)", "actions": ["answerJob"], "ask": ask,
            ]
        }
    }

    /// One question a press or a few words answer: yes or no, one pick from a
    /// short list, or words.
    private static func ask(_ open: [String: Any]) -> [String: Any]? {
        guard let questions = open["questions"] as? [[String: Any]], questions.count == 1,
              let q = questions.first, let id = open["id"] as? String else { return nil }
        let type = q["type"] as? String ?? ""
        var out: [String: Any] = ["id": id, "question": q["id"] as? String ?? "", "type": type,
                                  "text": q["text"] as? String ?? ""]
        switch type {
        case "confirm":
            out["yes"] = q["yes"] as? String ?? "Yes"
            out["no"] = q["no"] as? String ?? "No"
        case "choice":
            let labels = (q["options"] as? [Any] ?? []).compactMap { ($0 as? [String: Any])?["label"] as? String ?? $0 as? String }
            guard q["multiple"] as? Bool != true, !labels.isEmpty, labels.count <= maxChoices,
                  labels.allSatisfy({ $0.count <= maxOptionChars }) else { return nil }
            out["options"] = labels
            if q["other"] as? Bool == true { out["other"] = true }
        case "text":
            break
        default:
            return nil
        }
        return out
    }
}
