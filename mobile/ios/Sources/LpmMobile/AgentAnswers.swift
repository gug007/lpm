import Foundation

/// One answer a terminal's agent gave, as the raw markdown it wrote, so a copy
/// keeps tables and code fences. `at` is unix millis, nil when the transcript
/// record carried no timestamp.
struct RecentAnswer {
    let text: String
    let at: Int?

    init(_ o: [String: Any]) {
        text = o["text"] as? String ?? ""
        at = o["at"] as? Int
    }

    /// What it says, for a row two lines tall. Mirrors the desktop's answerPreview.
    var preview: String { AnswerPreview.of(text) }
}

extension Wire {
    static func answers(id: String, project: String, limit: Int, reqId: String) -> String {
        json(["t": "answers", "id": id, "project": project, "limit": limit, "reqId": reqId])
    }

    /// The last answer of a past session, from a Mac with "sessionAnswers".
    static func lastAnswer(of session: AgentSession, project: String, reqId: String) -> String {
        json(["t": "answers", "session": ["provider": session.provider, "sessionId": session.sessionId],
              "project": project, "limit": 1, "reqId": reqId])
    }
}
