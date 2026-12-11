import Foundation

/// One option pressed on the large Agents widget: the agent's tab, the question it was
/// read from and the answer, all as the widget showed them.
struct AgentWidgetAnswer: Codable, Equatable {
    enum Outcome: Equatable {
        case sent
        /// The Mac turned it down: the question on the widget isn't what the agent asks
        /// any more.
        case refused(String)
        /// It never got there, so it can be pressed again.
        case unreachable(String)
    }

    let macId: String
    let project: String
    let terminalId: String
    /// The status entry key.
    let key: String
    /// The tab's title, to say which answer failed.
    let title: String
    let ts: Int
    let dialog: String
    let action: AgentAnswerAction
    let option: String

    /// Nil for a row with no terminal or no question to answer.
    init?(_ option: AgentWidgetAsk.Option, on item: AgentWidgetItem) {
        guard !item.macId.isEmpty, let terminalId = item.row.terminalId, let ask = item.row.ask else { return nil }
        macId = item.macId
        project = item.row.project
        self.terminalId = terminalId
        key = item.row.key
        title = item.row.title
        ts = ask.ts
        dialog = ask.id
        action = option.action
        self.option = option.key
    }
}

extension AgentWidgetMac {
    /// These rows with the questions `old` had for the waits that still stand, where the
    /// live list hasn't read them off the terminal itself.
    func keepingAsks(of old: AgentWidgetMac) -> AgentWidgetMac {
        var mac = self
        for r in mac.rows.indices where mac.rows[r].state == .needsYou && mac.rows[r].ask == nil {
            let row = mac.rows[r]
            mac.rows[r].ask = old.rows.first { $0.project == row.project && $0.key == row.key }?.ask
                .flatMap { $0.ts >= row.since ?? 0 ? $0 : nil }
        }
        return mac
    }
}

extension Array where Element == AgentWidgetMac {
    /// Writes an answer's outcome on the row it was pressed on, while that row still
    /// shows the same question. False when there's nothing to change.
    mutating func settle(_ answer: AgentWidgetAnswer, _ outcome: AgentWidgetAnswer.Outcome, now: Int) -> Bool {
        guard let m = firstIndex(where: { $0.id == answer.macId }),
              let r = self[m].rows.firstIndex(where: {
                  $0.project == answer.project && $0.key == answer.key
                      && $0.ask?.id == answer.dialog && $0.ask?.ts == answer.ts
              }) else { return false }
        switch outcome {
        case .sent:
            // The agent takes the answer and goes on; a push says when it next stops.
            self[m].rows[r].ask = nil
            self[m].rows[r].answered = true
            self[m].rows[r].state = .working
            self[m].rows[r].since = now
            self[m].rows[r].until = nil
        case .refused(let error):
            self[m].rows[r].ask?.error = error
            self[m].rows[r].ask?.options = []
        case .unreachable(let error):
            self[m].rows[r].ask?.error = error
        }
        return true
    }
}

extension Array where Element == AgentWidgetRow {
    /// What's left once the Mac withdrew the statuses of `gone` (`PushPayload.statusIdentity`):
    /// their rows go, but for one answered from the widget, whose wait is what ended.
    func withdrawing(_ gone: Set<String>) -> [AgentWidgetRow] {
        compactMap { row in
            guard gone.contains(PushPayload.statusIdentity(project: row.project, statusKey: row.key)) else { return row }
            guard row.answered == true else { return nil }
            var row = row
            row.answered = nil
            return row
        }
    }
}
