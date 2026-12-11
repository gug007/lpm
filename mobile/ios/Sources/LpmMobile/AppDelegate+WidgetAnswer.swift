import UIKit

/// The Agents widget's answers, which the system runs in the app.
extension AppDelegate {
    @MainActor
    func wireWidgetAnswers() {
        WidgetAnswerIntent.handler = { [weak self] answer in
            // Drawn before the lock was turned on: the widget's next press asks for it.
            guard !AppLock.shared.enabled else { return AgentWidgetLock.set(true) }
            _ = await self?.send(answer)
        }
        WidgetAnswerUnlockIntent.handler = { [weak self] answer in
            Task { @MainActor in
                guard await AppLock.shared.opened(), let self else { return }
                self.open(NotificationOpenTarget(serverId: answer.macId, project: answer.project,
                                                 terminal: answer.terminalId))
                if let reason = await self.send(answer) { self.model?.actionError = "Not sent: \(reason)" }
            }
        }
    }

    /// Sends it and says on the widget how it went. Why it didn't take, if so.
    @MainActor
    private func send(_ answer: AgentWidgetAnswer) async -> String? {
        let sent = await answers.deliver(AgentAnswer(answer), live: answerLive)
        let outcome: AgentWidgetAnswer.Outcome = switch sent {
        case .sent: .sent
        case .refused(let reason): .refused(reason)
        case .failed(let reason): .unreachable(reason)
        }
        await Task.detached(priority: .userInitiated) { AgentWidgetStore.answered(answer, outcome) }.value
        return sent.failure
    }
}
