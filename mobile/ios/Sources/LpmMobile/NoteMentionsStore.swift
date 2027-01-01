import Foundation

/// The notes the composer's "@" list offers, reached as `model.notes.mentions`. Read
/// at an "@", for the newest and then for what's typed after it: one read at a time,
/// and after it the one for what was typed meanwhile.
@Observable @MainActor
final class NoteMentionsStore {
    @ObservationIgnored weak var model: AppModel?
    @ObservationIgnored let requests = MacRequests<[MentionNote]>(timeout: .seconds(10))
    @ObservationIgnored private var reading = false
    @ObservationIgnored private var next: (project: String, query: String)?

    /// The newest notes of each project, and those last found in it by their words.
    private(set) var latest: [String: [MentionNote]] = [:]
    private(set) var found: [String: [MentionNote]] = [:]

    private static let limit = 20
    /// Shorter than this is in nearly every note.
    private static let minSearch = 2

    /// None on a Mac that can't send them, or whose notes don't open.
    func notes(_ project: String, matching fragment: String) -> [MentionNote] {
        guard fragment.isEmpty || fragment.count >= Self.minSearch else { return [] }
        let known = latest[project] ?? []
        return (fragment.isEmpty ? known : (found[project] ?? []) + known).matching(fragment)
    }

    func read(_ project: String, fragment: String) async {
        guard let client = model?.client, client.hostFeatures.contains(LpmClient.notesMentionsFeature),
              fragment.isEmpty || fragment.count >= Self.minSearch else { return }
        next = (project, fragment)
        guard !reading else { return }
        reading = true
        defer { reading = false }
        while let (project, query) = next {
            next = nil
            let notes = (try? await requests.request { reqId in
                client.notesMentions(project: project, query: query, limit: Self.limit, reqId: reqId)
            }) ?? []
            if query.isEmpty { latest[project] = notes } else { found[project] = notes }
        }
    }
}
