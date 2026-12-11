import Foundation

/// The terminal whose agent answers the copy key reads.
struct AnswerSource: Equatable {
    let terminal: String
    let project: String
    /// The call that sent off a subagent, to read that agent's own conversation.
    var agent: String? = nil

    /// Its conversation's key in `ConversationStore`.
    var key: String { Self.key(terminal: terminal, agent: agent) }

    static func key(terminal: String, agent: String?) -> String {
        agent.map { "\(terminal)\u{0}\($0)" } ?? terminal
    }
}

extension AppModel {
    /// The terminal whose answers the copy key offers, on a Mac that serves them.
    func answerSource(terminal id: String, project name: String) -> AnswerSource? {
        guard client?.hostFeatures.contains(LpmClient.agentAnswersFeature) == true else { return nil }
        return transcriptSource(terminal: id, project: name)
    }

    /// Only Claude Code, Codex and OpenCode transcripts are read: an SSH project's live
    /// on the server, and another computer's tab keeps its own. An OpenCode tab has one
    /// once its Mac lists it with a conversation: OpenCode 1 never says which it runs.
    func transcriptSource(terminal id: String, project name: String) -> AnswerSource? {
        guard let term = terminals[name]?.first(where: { $0.id == id }),
              ["claude", "codex"].contains(term.cli) || (term.cli == "opencode" && term.canContinueIn), !term.remote,
              !(projects.first { $0.name == name }?.isRemote ?? false)
        else { return nil }
        return AnswerSource(terminal: id, project: name)
    }

    /// Where a reply's pictures and videos are asked for: its tab on a Mac that reads
    /// its transcript, which names them with each answer.
    func replySource(terminal id: String, project name: String) -> AnswerSource? {
        guard client?.hostFeatures.contains(LpmClient.agentAnswersFeature) == true,
              projects.first(where: { $0.name == name })?.isRemote == false else { return nil }
        return AnswerSource(terminal: id, project: name)
    }

    /// While the agent is producing the next answer, the last one isn't worth
    /// copying, the same rule the desktop's copy pill follows.
    func isAgentWorking(_ source: AnswerSource) -> Bool {
        agentRow(terminal: source.terminal, project: source.project)?.state == .working
    }

    /// The terminal agent's latest answers, newest first.
    func recentAnswers(_ source: AnswerSource, limit: Int) async throws -> [RecentAnswer] {
        let client = client
        return try await answerRequests.request { reqId in
            client?.requestAnswers(id: source.terminal, project: source.project, limit: limit, reqId: reqId)
        }
    }

    func wireAnswers(_ c: LpmClient) {
        c.onAnswers = { [weak self] reqId, answers, error in
            self?.answerRequests.deliver(reqId: reqId, answers, error: error)
        }
    }
}
