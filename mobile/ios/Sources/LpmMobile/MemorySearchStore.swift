import Foundation

/// The Mac's half of a memory search, reached as `model.memory.search`: the list
/// holds only the start of each session's text, so the Mac looks through the rest.
/// An older Mac isn't asked, and what the phone holds stands alone.
@Observable @MainActor
final class MemorySearchStore {
    struct Answer {
        let query: String
        var hits: [MemorySearchHit] = []
        var error: String?
    }

    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    private(set) var answers: [String: Answer] = [:]
    @ObservationIgnored private var asked: [String: String] = [:]
    @ObservationIgnored private let timeout = GenerationTimeout<String>()

    /// Whether the Mac looks through the whole text of each session.
    var searchesText: Bool { client?.hostFeatures.contains(LpmClient.memorySearchFeature) == true }

    func ask(_ project: String, _ query: String) {
        let query = Self.trimmed(query)
        guard searchesText, !query.isEmpty else { return clear(project) }
        asked[project] = query
        client?.searchMemory(project: project, query: query)
        timeout.arm(project, seconds: 25) { [weak self] in
            self?.apply(project, query: query, hits: nil, error: "Search timed out. Try again.")
        }
    }

    func clear(_ project: String) {
        timeout.cancel(project)
        asked[project] = nil
        answers[project] = nil
    }

    /// The sessions changed on the Mac, so what a search found may have too.
    func listChanged(_ project: String) {
        if let query = asked[project] { ask(project, query) }
    }

    /// What the Mac found for `query`, nil until it answers.
    func hits(_ project: String, _ query: String) -> [MemorySearchHit]? { answer(project, query)?.hits }
    func error(_ project: String, _ query: String) -> String? { answer(project, query)?.error }

    /// The Mac's answer is still to come, so finding nothing yet says nothing.
    func searching(_ project: String, _ query: String) -> Bool {
        searchesText && !Self.trimmed(query).isEmpty && answer(project, query) == nil
    }

    func apply(_ project: String, query: String, hits: [MemorySearchHit]?, error: String?) {
        guard asked[project] == query else { return }
        timeout.cancel(project)
        answers[project] = Answer(query: query, hits: hits ?? [], error: error)
    }

    /// The socket was replaced, and an answer still due with it: ask again.
    func handleConnectionReset() {
        timeout.cancelAll()
        for (project, query) in asked where answers[project]?.query != query { ask(project, query) }
    }

    private func answer(_ project: String, _ query: String) -> Answer? {
        answers[project].flatMap { $0.query == Self.trimmed(query) ? $0 : nil }
    }

    private static func trimmed(_ query: String) -> String {
        query.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
