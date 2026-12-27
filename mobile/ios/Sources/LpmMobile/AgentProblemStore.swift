import Foundation

/// What agents stopped on a problem said went wrong, reached as `model.agentProblems`:
/// read off the end of a stopped agent's conversation while its row is on screen, and
/// answered from there with another try — the desktop's AgentProblemReader.
@Observable @MainActor
final class AgentProblemStore {
    @ObservationIgnored weak var model: AppModel?

    /// Terminals told to try again, until their agent has had time to take it.
    private(set) var trying: Set<String> = []
    /// Why the last try didn't reach the agent, by terminal id.
    private(set) var errors: [String: String] = [:]
    @ObservationIgnored private let sent = MacRequests<Bool>(timeout: .seconds(15))
    /// The problem each terminal's conversation was last read for, by when it began.
    @ObservationIgnored private var read: [String: Int] = [:]

    /// The agent writes what went wrong a moment after it reports that it stopped.
    private static let writesWithin: Duration = .seconds(6)
    /// The agent takes the prompt, and its row moves on, well within this.
    private static let settles: Duration = .seconds(4)

    /// What the agent's last turn failed with; nil when it doesn't say, or until read.
    func text(terminal: String) -> String? {
        model.flatMap { ConversationNotices.failure($0.conversations.list(terminal).items) }
    }

    /// Follows the stopped agent's conversation long enough to know why it stopped,
    /// once for each problem.
    func read(project: String, terminal: String, since: Int) async {
        guard read[terminal] != since, let model,
              let source = model.conversationSource(terminal: terminal, project: project) else { return }
        let watch = Task { await model.conversations.follow(source) }
        try? await Task.sleep(for: Self.writesWithin)
        watch.cancel()
        if !Task.isCancelled { read[terminal] = since }
    }

    /// The Mac types a reply into an agent whose tab isn't on screen here.
    var canTryAgain: Bool {
        model?.client?.hostFeatures.contains(LpmClient.answerAgentFeature) == true
    }

    /// Tells a stopped agent to pick up where it left off.
    func tryAgain(_ row: ProjectAgentRow, project: String, terminal: String) {
        guard let model, let client = model.client, canTryAgain, trying.insert(terminal).inserted else { return }
        Haptics.tap()
        errors[terminal] = nil
        let ts = model.projects.first { $0.name == project }?.statusEntries.first { $0.key == row.id }?.timestamp
        let answer = AgentAnswer(carryOn: row, project: project, terminal: terminal, ts: ts ?? 0)
        Task {
            do {
                _ = try await sent.request { client.answerAgent(answer, reqId: $0) }
                try? await Task.sleep(for: Self.settles)
            } catch {
                errors[terminal] = error.localizedDescription
            }
            trying.remove(terminal)
        }
    }

    func applyAnswer(reqId: String, error: String?) {
        sent.deliver(reqId: reqId, error == nil ? true : nil, error: error)
    }

    func handleConnectionReset() {
        sent.failAll()
    }
}
