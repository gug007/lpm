import Foundation

extension AppModel {
    /// Send an automation question's answer from a notification over the live
    /// session, when that is with the notification's Mac. Nil means it isn't —
    /// or, for a press, that the session went quiet, which an errand connection
    /// can safely try again: the Mac takes only the first answer. Words written
    /// aren't sent twice.
    func answerJobLive(_ answer: JobAnswer) async -> AgentAnswerSender.Outcome? {
        guard case .ready = connection, let client, !client.isVerifying,
              let record = activeRecord, record.via == nil,
              let serverId = record.serverId, serverId == answer.serverId
        else { return nil }
        let key = automationKey(answer.project, answer.jobId)
        let reply: String?? = await withCheckedContinuation { continuation in
            jobAnswerWaiters.removeValue(forKey: key)?.resume(returning: .none)
            jobAnswerWaiters[key] = continuation
            answerAutomationQuestion(project: answer.project, jobId: answer.jobId, askId: answer.askId,
                                     answers: answer.answers)
            DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
                self?.jobAnswerWaiters.removeValue(forKey: key)?.resume(returning: .none)
            }
        }
        switch reply {
        case .none:
            return answer.written ? .failed("Couldn't reach \(record.displayName).") : nil
        case .some(.none):
            return .sent
        case .some(.some(let error)):
            return .failed(error)
        }
    }

    func noteJobAnswer(project: String, jobId: String, error: String?) {
        jobAnswerWaiters.removeValue(forKey: automationKey(project, jobId))?.resume(returning: .some(error))
    }
}
