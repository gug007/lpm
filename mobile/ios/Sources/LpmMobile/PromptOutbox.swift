import Foundation

/// An agent's prompt sent while its Mac was away, kept on the phone until the Mac
/// takes it.
struct KeptPrompt: Codable, Identifiable, Equatable {
    /// How long one waits for its Mac before it stops.
    static let lifetime: TimeInterval = 7 * 24 * 3600

    var id = UUID()
    /// The saved Mac's local id.
    let mac: UUID
    let project: String
    let terminal: String
    /// The tab's lasting key, which finds it once a restart gave it another terminal.
    let tab: String
    let label: String
    let agent: String
    let text: String
    /// The to-do it is, if any, which runs once it goes in.
    var todo: String?
    /// The saved draft it was opened from, if any, which leaves Drafts once it goes in.
    var draft: String?
    var queuedAt = Date()
    /// Why it stopped waiting: it goes again only when asked to.
    var failure: String?

    func overdue(at now: Date) -> Bool { now.timeIntervalSince(queuedAt) >= Self.lifetime }
}

/// The prompts kept for Macs that were away, oldest first, in a file of the app's own.
@MainActor
final class PromptOutbox {
    enum Answer: Equatable {
        case taken
        case refused(String)
        /// The link dropped, or the Mac said nothing in time.
        case none
    }

    private let file: URL
    private(set) lazy var prompts: [KeptPrompt] = read()
    /// On their way to a Mac now, so nothing else sends them.
    private(set) var sending: Set<UUID> = []
    private var sweeping = false
    private var askedAgain = false
    private let requests = MacRequests<Answer>(timeout: .seconds(15))

    init(file: URL = URL.applicationSupportDirectory.appending(path: "waiting-prompts.json")) {
        self.file = file
    }

    /// Those kept for a tab, by its terminal or its lasting key.
    func prompts(on mac: UUID, project: String, terminal: String, tab: String) -> [KeptPrompt] {
        prompts.filter { $0.mac == mac && $0.project == project && ($0.terminal == terminal || $0.tab == tab) }
    }

    /// Those still to send.
    var waiting: [KeptPrompt] { prompts.filter { $0.failure == nil } }

    func add(_ prompt: KeptPrompt) { change { $0.append(prompt) } }

    func remove(_ id: UUID) { change { $0.removeAll { $0.id == id } } }

    func fail(_ id: UUID, _ reason: String) { update(id) { $0.failure = reason } }

    func retry(_ id: UUID) {
        update(id) {
            $0.failure = nil
            $0.queuedAt = Date()
        }
    }

    /// Forget a Mac the phone no longer has.
    func forget(_ mac: UUID) { change { $0.removeAll { $0.mac == mac } } }

    /// Let go of those that stopped waiting a week ago and nobody looked at.
    func dropStale(now: Date = Date()) {
        change { $0.removeAll { $0.failure != nil && now.timeIntervalSince($0.queuedAt) >= 2 * KeptPrompt.lifetime } }
    }

    /// Starts a sweep; one asked for while another runs has it go round again, as the
    /// link may have come back under it.
    func begin() -> Bool {
        askedAgain = sweeping
        guard !sweeping else { return false }
        sweeping = true
        return true
    }

    func goAgain() -> Bool {
        guard askedAgain else {
            sweeping = false
            return false
        }
        askedAgain = false
        return true
    }

    /// Hands a prompt to the Mac at the other end of `client` and waits for its answer.
    func ask(_ prompt: KeptPrompt, over client: LpmClient) async -> Answer {
        sending.insert(prompt.id)
        defer { sending.remove(prompt.id) }
        return (try? await requests.request { client.queuePrompt(prompt, reqId: $0) }) ?? Answer.none
    }

    func answered(_ reqId: String, _ answer: Answer) {
        requests.deliver(reqId: reqId, answer, error: nil)
    }

    private func update(_ id: UUID, _ edit: (inout KeptPrompt) -> Void) {
        change { list in
            guard let index = list.firstIndex(where: { $0.id == id }) else { return }
            edit(&list[index])
        }
    }

    private func change(_ edit: (inout [KeptPrompt]) -> Void) {
        let before = prompts
        edit(&prompts)
        guard prompts != before else { return }
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? JSONEncoder().encode(prompts).write(to: file, options: .atomic)
    }

    private func read() -> [KeptPrompt] {
        guard let data = try? Data(contentsOf: file) else { return [] }
        return (try? JSONDecoder().decode([KeptPrompt].self, from: data)) ?? []
    }
}
