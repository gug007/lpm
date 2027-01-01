import Foundation

/// How a past session's agent last answered.
enum PastAnswer: Equatable {
    case said(String)
    case none
    /// Why it can't be shown.
    case unread(String)

    var text: String {
        switch self {
        case .said(let text): return text
        case .none: return "No answer yet"
        case .unread(let why): return why
        }
    }
}

extension AppModel {
    /// The Mac reads the last answer of a session it lists (`answers` with a `session`).
    var canReadPastAnswers: Bool {
        client?.hostFeatures.contains(LpmClient.sessionAnswersFeature) == true
    }

    /// Ask how `session` ended. What was read before stays up until the new answer is in.
    func readPastAnswer(_ session: AgentSession, project: String) async {
        let client = client
        do {
            let answers = try await answerRequests.request { reqId in
                client?.requestLastAnswer(of: session, project: project, reqId: reqId)
            }
            let preview = answers.first?.preview ?? ""
            agentLaunch.pastAnswers[session.key] = preview.isEmpty ? PastAnswer.none : .said(preview)
        } catch {
            if case .said = agentLaunch.pastAnswers[session.key] { return }
            let unanswered = (error as? MacRequestError)?.unanswered == true
            agentLaunch.pastAnswers[session.key] =
                .unread(unanswered ? error.localizedDescription : "Its answers can't be read here")
        }
    }
}
