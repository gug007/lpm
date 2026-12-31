import UIKit

/// One terminal's conversation as the phone has it.
struct ConversationList: Equatable {
    var items: [ConversationItem] = []
    /// There are entries before the first one.
    var more = false
    /// The Mac has sent it at least once.
    var loaded = false
    var error: String?
    var loadingEarlier = false
    /// The entry the Mac keeps it current from.
    var start: String?
    /// Prompts sent from here the transcript doesn't have yet, oldest first.
    var sending: [PendingPrompt] = []
    /// How full the agent's context window is, as the last frame that said put it.
    var usage: ConversationUsage?
    /// What holds the agent up, as the newest frame put it.
    var held: ConversationHeld?
    /// The mode the agent is in, as the newest frame put it.
    var mode: ConversationMode?
    /// The messages pinned; nil where the Mac can't keep them.
    var pins: [ConversationPin]?
    /// The videos made of its answers; nil where the Mac makes none.
    var videos: [AnswerVideo]?
    /// Why it makes none, when it says.
    var videosOff: String?
    /// The videos its own agent makes.
    var agentVideos: [AgentVideo] = []
    /// Set while what `sending` can have landed in isn't all read.
    var gap: ConversationGap?

    /// A whole list. What was scrolled back to stays when the list goes on from
    /// it; anything else is another conversation.
    mutating func reset(_ update: ConversationUpdate) {
        let gap = gap ?? ConversationGap(self)
        let head = update.items.first.flatMap { first in items.firstIndex { $0.id == first.id } }
        if let head, head > 0 {
            items = items[..<head] + update.items
        } else {
            items = update.items
            more = update.more
        }
        start = update.items.first?.id
        settle(after: gap)
    }

    /// Entries that changed, and new ones.
    mutating func apply(_ changed: [ConversationItem]) {
        for item in changed {
            if let at = items.lastIndex(where: { $0.id == item.id }) {
                items[at] = item
            } else {
                items.append(item)
                if gap == nil { settle([item], inOrder: true) }
            }
        }
        if let gap { settle(after: gap) }
    }
}

/// A prompt on its way to the agent.
struct PendingPrompt: Identifiable, Equatable {
    let id = UUID()
    let text: String
    var at = Date()
    /// The newest entry its chat had then: only what came after can be this.
    var after: String?
    /// Sent while the agent was busy with a turn: it takes it when it gets to it.
    var queued: Bool
    /// Sent without scrolling: the reader stays where they are.
    var stay = false
    /// A "!" command, which the conversation holds only once it has run.
    var shell: Bool { text.hasPrefix("!") }
    /// A "/" command. The conversation may never hold it: some only open a panel in
    /// the terminal, and Codex writes none of them down.
    var command: Bool { text.range(of: #"^/[A-Za-z][^\s/]*(\s|$)"#, options: .regularExpression) != nil }
    /// All of it is typed into the terminal.
    var delivered = false
    /// Never showed up in the conversation: it didn't reach the agent.
    var failed = false
    /// A command that never showed up: only the terminal tells what it did.
    var inTerminal = false
    /// What kept a failed prompt from being sent.
    var heldBy: PromptHold?
    var onItsWay: Bool { !failed && !inTerminal }
    /// It waits in the agent's queue for its next step.
    var waits: Bool { queued && onItsWay }
}

/// An image attached to a prompt, as the phone has it.
enum ConversationImage: Equatable {
    case loading
    /// Small enough for its bubble, made off the main thread, and the picture whole.
    case loaded(thumb: UIImage, full: UIImage)
    case failed(String)
}

/// What a tool call's opened line shows.
enum ConversationDetail: Equatable {
    case loading
    case parts([ConversationPart])
    case failed(String)

    /// Read, or it couldn't be.
    var isHere: Bool { self != .loading }
}

/// The conversations of agent tabs, reached as `model.conversations`: pushed by the
/// Mac while a tab's Conversation view is on screen, and kept while the app runs so
/// going back to it shows what was there.
@Observable @MainActor
final class ConversationStore {
    @ObservationIgnored weak var model: AppModel? { didSet { media.model = model } }
    private var client: LpmClient? { model?.client }
    /// The pictures and videos answers name.
    let media = ConversationMediaStore()

    private(set) var lists: [String: ConversationList] = [:]
    /// Opened tool calls by "terminal/entry/state": a call that finishes has more
    /// to show than it did.
    private(set) var details: [String: ConversationDetail] = [:]
    /// Each call's parts as last read, by "terminal/entry": a call that moves on shows
    /// these until what it has now is read, rather than loading again.
    private var held: [String: [ConversationPart]] = [:]
    /// The calls whose parts were read uncut, oldest first, each with what it had before:
    /// they can be long, so few are kept.
    @ObservationIgnored private var wholes: [(key: String, cut: [ConversationPart])] = []
    private static let wholesKept = 8
    /// The terminals on screen, each with how many screens show it.
    @ObservationIgnored private var watched: [String: (source: AnswerSource, screens: Int)] = [:]
    /// The terminals whose list was read since they came on screen: only that one says
    /// what became of a prompt.
    @ObservationIgnored private var upToDate: Set<String> = []
    /// The terminals whose prompts are being looked for further back.
    @ObservationIgnored private var settlingBack: Set<String> = []
    /// The prompts given their time to show up.
    @ObservationIgnored private var lapsing: Set<UUID> = []
    @ObservationIgnored private let pages = MacRequests<ConversationPage>(timeout: .seconds(20))
    @ObservationIgnored private let parts = MacRequests<[ConversationPart]>(timeout: .seconds(20))
    @ObservationIgnored private let pins = MacRequests<[ConversationPin]>(timeout: .seconds(20))
    @ObservationIgnored private let films = MacRequests<[AnswerVideo]>(timeout: .seconds(20))
    @ObservationIgnored private let modes = MacRequests<ConversationMode>(timeout: .seconds(20))
    /// The tabs whose agent is being switched to another mode.
    private(set) var switchingMode: Set<String> = []
    /// Prompts' attached images by "terminal/entry/index", fetched as they show.
    private(set) var images: [String: ConversationImage] = [:]
    @ObservationIgnored private let pictures = MacRequests<Data>(timeout: .seconds(30))
    /// Where each tab's reader got to.
    @ObservationIgnored let seen = ConversationSeen()

    /// How long a prompt sent to an agent that isn't working may take to show up.
    private static let sendingLapse: Duration = .seconds(12)
    /// How often a send is looked at until it's in the terminal.
    private static let submittingLook: Duration = .milliseconds(500)

    var available: Bool { client?.hostFeatures.contains(LpmClient.agentConversationFeature) == true }
    /// The Mac reads the agents Claude sends off, so their own chats open here.
    var showsAgents: Bool { client?.hostFeatures.contains(LpmClient.conversationAgentsFeature) == true }
    /// The agent whose own chat shows over each tab's, by terminal, kept current by
    /// the tab's chat, which knows whether it's still at work.
    private(set) var openAgents: [String: OpenAgent] = [:]
    /// The tabs whose list of agents is folded to one line.
    private(set) var foldedTrays: Set<String> = []

    func openAgent(_ terminal: String, _ agent: OpenAgent?) {
        if openAgents[terminal] != agent { openAgents[terminal] = agent }
    }

    func foldTray(_ terminal: String, _ folded: Bool) {
        if folded { foldedTrays.insert(terminal) } else { foldedTrays.remove(terminal) }
    }
    var showsImages: Bool { client?.hostFeatures.contains(LpmClient.conversationImagesFeature) == true }

    func list(_ terminal: String) -> ConversationList { lists[terminal] ?? ConversationList() }

    /// The list as its chat shows it.
    func shown(_ terminal: String) -> ConversationList {
        var list = list(terminal)
        list.sending = list.stillSending
        return list
    }

    // MARK: Following a terminal

    /// Keeps a terminal's conversation current until cancelled. The Mac forgets a
    /// dropped connection's watch, so the screen asks again once the link is back.
    func follow(_ source: AnswerSource) async {
        let id = source.key
        watched[id] = (source, (watched[id]?.screens ?? 0) + 1)
        client?.watchConversation(id: source.terminal, project: source.project, agent: source.agent)
        while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
        let left = (watched[id]?.screens ?? 1) - 1
        watched[id] = left > 0 ? (source, left) : nil
        guard left <= 0 else { return }
        upToDate.remove(id)
        client?.unwatchConversation(id: source.terminal, agent: source.agent)
        // No frame says any more when it's over.
        if lists[id]?.held != nil { lists[id]?.held = nil }
        if lists[id]?.mode != nil { lists[id]?.mode = nil }
    }

    func apply(_ update: ConversationUpdate) {
        guard !update.id.isEmpty else { return }
        let key = update.key
        var list = list(key)
        list.error = update.error
        if update.error == nil {
            if update.reset { list.reset(update) } else { list.apply(update.items) }
            list.loaded = true
            if let usage = update.usage { list.usage = usage }
            list.held = update.held
            list.mode = update.mode
            if let pins = update.pins { list.pins = pins }
            if update.reset || update.videos != nil {
                list.videos = update.videos
                list.videosOff = update.videosOff
            }
            if update.reset || update.agentVideos != nil { list.agentVideos = update.agentVideos ?? [] }
            if update.agent == nil { seen.arrived(update.id, newest: list.items.last?.id) }
        }
        if lists[key] != list {
            lists[key] = list
            if update.reset { sayKept(update.id, agent: update.agent) }
        }
        guard update.error == nil, let source = watched[key]?.source else { return }
        upToDate.insert(key)
        guard update.reset else { return }
        list.sending.filter(\.delivered).forEach { giveTime($0, source) }
        settleBack(source)
    }

    /// Reads what came in between where a chat's prompts were last settled and its list, which
    /// has only the newest entries as it's sent whole.
    private func settleBack(_ source: AnswerSource) {
        let key = source.key
        guard let gap = lists[key]?.gap else { return }
        // What's left on its way may need no more than the list has.
        lists[key]?.settle(after: gap)
        guard let list = lists[key], list.gap != nil, let first = list.items.first?.id,
              settlingBack.insert(key).inserted else { return }
        Task { [weak self] in
            let back = await self?.entriesBack(source, from: first, to: list.predatesSent(after: gap))
            self?.settlingBack.remove(key)
            guard let back else { return }
            if self?.lists[key]?.settle(reading: back.items, before: first) == false { self?.settleBack(source) }
        }
    }

    /// The entries the list holds from before the Mac's are kept current too.
    private func sayKept(_ terminal: String, agent: String?) {
        let key = AnswerSource.key(terminal: terminal, agent: agent)
        guard let kept = lists[key]?.kept else { return }
        client?.keepConversation(id: terminal, kept, agent: agent)
        lists[key]?.start = kept.from
    }

    // MARK: Earlier entries and opened calls

    func loadEarlier(_ source: AnswerSource) async {
        let id = source.key
        guard var list = lists[id], list.more, !list.loadingEarlier, let first = list.items.first else { return }
        list.loadingEarlier = true
        lists[id] = list
        let page = try? await pages.request { [weak self] reqId in
            self?.client?.requestConversationPage(id: source.terminal, project: source.project, before: first.id,
                                                  reqId: reqId, agent: source.agent)
        }
        lists[id]?.loadingEarlier = false
        // Only what still goes before the list as it is now.
        guard let page, lists[id]?.items.first?.id == first.id else { return }
        lists[id]?.items.insert(contentsOf: page.items, at: 0)
        lists[id]?.more = page.more
        sayKept(source.terminal, agent: source.agent)
    }

    /// Loads everything back to the entry `id`; false when it couldn't. The Mac answers
    /// with as many as fit at once, so one far back takes a few, put together before the
    /// list has them.
    func loadBack(_ source: AnswerSource, to id: String) async -> Bool {
        let key = source.key
        guard let first = lists[key]?.items.first?.id,
              let (found, more) = await entriesBack(source, from: first, until: id, to: { $0.id == id }),
              var list = lists[key] else { return false }
        // What was scrolled back to meanwhile is in both.
        let known = Set(list.items.map(\.id))
        guard let at = list.items.firstIndex(where: { $0.id == first }) else { return false }
        let added = found.filter { !known.contains($0.id) }
        if !added.isEmpty {
            list.items = added + list.items
            list.more = more
            lists[key] = list
            sayKept(source.terminal, agent: source.agent)
        } else if at == 0 {
            lists[key]?.more = more
        }
        return lists[key]?.items.contains { $0.id == id } == true
    }

    /// The entries before `first`, back past the nearest `sought` one; nil when they couldn't
    /// be read. With `until`, the Mac knows which it is, and sends as many as fit at once.
    private func entriesBack(_ source: AnswerSource, from first: String, until: String? = nil,
                             to sought: (ConversationItem) -> Bool) async -> (items: [ConversationItem], more: Bool)? {
        var found: [ConversationItem] = []
        var before = first
        var more = true
        while more, !found.contains(where: sought) {
            let page = try? await pages.request { [weak self] reqId in
                self?.client?.requestConversationPage(id: source.terminal, project: source.project, before: before,
                                                      until: until, reqId: reqId, agent: source.agent)
            }
            guard let page else { return nil }
            found = page.items + found
            more = page.more
            guard let start = page.items.first?.id else { break }
            before = start
        }
        return (found, more)
    }

    /// Pins a message, for every device; gives what went wrong.
    func pin(_ source: AnswerSource, item: String, at: Date?, text: String) async -> String? {
        await changePins(source) { [weak self] reqId in
            self?.client?.pinConversation(id: source.terminal, project: source.project, item: item, at: at, text: text,
                                          reqId: reqId)
        }
    }

    func unpin(_ source: AnswerSource, item: String) async -> String? {
        await changePins(source) { [weak self] reqId in
            self?.client?.unpinConversation(id: source.terminal, project: source.project, item: item, reqId: reqId)
        }
    }

    /// Has the Mac make a video of an answer, in place of the last one; gives what went wrong.
    func makeVideo(_ source: AnswerSource, item: String, depth: AnswerVideoDepth,
                   quality: VideoQuality?) async -> String? {
        await changeVideos(source) { [weak self] reqId in
            self?.client?.makeAnswerVideo(id: source.terminal, project: source.project, item: item, depth: depth,
                                          quality: quality, reqId: reqId)
        }
    }

    /// Has the Mac make a finished video again at another quality, as it is otherwise.
    func remakeVideo(_ source: AnswerSource, video: String, quality: VideoQuality) async -> String? {
        await changeVideos(source) { [weak self] reqId in
            self?.client?.remakeAnswerVideo(id: source.terminal, project: source.project, video: video,
                                            quality: quality, reqId: reqId)
        }
    }

    /// Takes a video away, or stops one on its way.
    func removeVideo(_ source: AnswerSource, video: String) async -> String? {
        await changeVideos(source) { [weak self] reqId in
            self?.client?.removeAnswerVideo(id: source.terminal, video: video, reqId: reqId)
        }
    }

    private func changeVideos(_ source: AnswerSource, _ send: (String) -> Void) async -> String? {
        do {
            let made = try await films.request(send)
            lists[source.key]?.videos = made
            return nil
        } catch {
            return error.localizedDescription
        }
    }

    private func changePins(_ source: AnswerSource, _ send: (String) -> Void) async -> String? {
        do {
            let kept = try await pins.request(send)
            lists[source.key]?.pins = kept
            return nil
        } catch {
            return error.localizedDescription
        }
    }

    /// Switches the agent to a mode; gives what went wrong.
    func setMode(_ source: AnswerSource, _ mode: String) async -> String? {
        switchingMode.insert(source.key)
        defer { switchingMode.remove(source.key) }
        do {
            let now = try await modes.request { [weak self] reqId in
                self?.client?.setAgentMode(project: source.project, terminalId: source.terminal, mode: mode, reqId: reqId)
            }
            if watched[source.key] != nil { lists[source.key]?.mode = now }
            return nil
        } catch {
            return error.localizedDescription
        }
    }

    func detail(_ source: AnswerSource, _ item: ConversationItem) -> ConversationDetail? {
        let found = details[key(source, item)]
        switch found {
        case .loading, nil: return held["\(source.key)/\(item.id)"].map { .parts($0) } ?? found
        case .parts, .failed: return found
        }
    }

    func loadDetail(_ source: AnswerSource, _ item: ConversationItem) async {
        let key = key(source, item)
        switch details[key] {
        case .loading, .parts: return
        case .failed, nil: details[key] = .loading
        }
        do {
            let loaded = try await requestParts(source, item)
            details[key] = .parts(loaded)
            held["\(source.key)/\(item.id)"] = loaded
        } catch {
            details[key] = .failed(error.localizedDescription)
        }
    }

    func requestParts(_ source: AnswerSource, _ item: ConversationItem,
                      whole: Bool = false) async throws -> [ConversationPart] {
        try await parts.request { [weak self] reqId in
            self?.client?.requestConversationDetail(id: source.terminal, project: source.project,
                                                    item: item.id, whole: whole, reqId: reqId, agent: source.agent)
        }
    }

    /// Reads a call's parts uncut, and keeps them until a few more are read.
    func loadWhole(_ source: AnswerSource, _ item: ConversationItem) async throws {
        let loaded = try await requestParts(source, item, whole: true)
        let key = key(source, item)
        guard case .parts(let cut)? = detail(source, item) else { return }
        details[key] = .parts(loaded)
        wholes.append((key, cut))
        guard wholes.count > Self.wholesKept else { return }
        let oldest = wholes.removeFirst()
        if case .parts? = details[oldest.key] { details[oldest.key] = .parts(oldest.cut) }
    }

    /// All a prompt says, once read: the list has only the start of a long one.
    func wholePrompt(_ source: AnswerSource, _ item: ConversationItem) -> String? {
        item.cut ? held["\(source.key)/\(item.id)"]?.first?.text : item.prompt
    }

    /// The same, read first when it has to be; nil when it couldn't be.
    func readWholePrompt(_ source: AnswerSource, _ item: ConversationItem) async -> String? {
        if let text = wholePrompt(source, item) { return text }
        let loaded = try? await requestParts(source, item)
        guard let loaded, let text = loaded.first?.text, !text.isEmpty else { return nil }
        held["\(source.key)/\(item.id)"] = loaded
        return text
    }

    func image(_ source: AnswerSource, item: String, index: Int) -> ConversationImage? {
        images[imageKey(source, item, index)]
    }

    func loadImage(_ source: AnswerSource, item: String, index: Int) async {
        let key = imageKey(source, item, index)
        switch images[key] {
        case .loading, .loaded: return
        case .failed, nil: images[key] = .loading
        }
        do {
            let data = try await pictures.request { [weak self] reqId in
                self?.client?.requestConversationImage(id: source.terminal, project: source.project, item: item,
                                                       index: index, reqId: reqId, agent: source.agent)
            }
            guard let full = UIImage(data: data) else {
                images[key] = .failed("Couldn't read the image.")
                return
            }
            let thumb = await full.byPreparingThumbnail(ofSize: Self.thumbSize(full.size)) ?? full
            images[key] = .loaded(thumb: thumb, full: full)
        } catch {
            images[key] = .failed(error.localizedDescription)
        }
    }

    /// Image `index` of the prompt `item` as the Mac keeps it, to attach again; nil when it can't be had.
    func imageData(_ source: AnswerSource, item: String, index: Int) async -> Data? {
        try? await pictures.request { [weak self] reqId in
            self?.client?.requestConversationImage(id: source.terminal, project: source.project, item: item,
                                                   index: index, reqId: reqId, agent: source.agent)
        }
    }

    private func imageKey(_ source: AnswerSource, _ item: String, _ index: Int) -> String {
        "\(source.key)/\(item)/\(index)"
    }

    /// Enough pixels to fill a prompt's thumbnail at 3×.
    private static func thumbSize(_ size: CGSize) -> CGSize {
        guard size.width > 0, size.height > 0 else { return size }
        let shown = ConversationImageThumb.frame(size)
        let scale = min(1, max(shown.width * 3 / size.width, shown.height * 3 / size.height))
        return CGSize(width: size.width * scale, height: size.height * scale)
    }

    private func key(_ source: AnswerSource, _ item: ConversationItem) -> String {
        "\(source.key)/\(item.id)/\(item.tool?.state.rawValue ?? "")"
    }

    // MARK: Prompts sent from here

    /// Shows a prompt sent from here until the transcript has it: an agent at work
    /// takes it only once it gets to it. Past that it never reached the agent, and
    /// says so until it's put away.
    func noteSent(_ terminal: String, _ text: String, stay: Bool = false) {
        model?.stopping.remove(terminal)
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let source = watched[terminal]?.source, !text.isEmpty else { return }
        let busy = model?.isAgentWorking(source) == true && !(lists[terminal]?.items.isEmpty ?? true)
        var prompt = PendingPrompt(text: text, after: ConversationGap.newestSettled(list(terminal).items),
                                   queued: busy, stay: stay)
        // Codex runs a command at once, even while it's at work.
        if prompt.command, model?.conversationProvider(source) == "codex" { prompt.queued = false }
        lists[terminal, default: ConversationList()].sending.append(prompt)
        guard !prompt.shell else { return }
        Task { [weak self] in
            while self?.model?.isSubmitting(terminal) == true { try? await Task.sleep(for: Self.submittingLook) }
            if let at = self?.lists[terminal]?.sending.firstIndex(where: { $0.id == prompt.id }) {
                self?.lists[terminal]?.sending[at].delivered = true
            }
            self?.giveTime(prompt, source)
        }
    }

    /// Says a prompt never reached the agent once it had its time to show up, and all it can
    /// have landed in is read. Off screen nothing says whether it did: it's given its time
    /// again with the next whole list.
    private func giveTime(_ prompt: PendingPrompt, _ source: AnswerSource) {
        let key = source.key
        guard prompt.onItsWay, lapsing.insert(prompt.id).inserted else { return }
        Task { [weak self] in
            repeat {
                try? await Task.sleep(for: Self.sendingLapse)
                if self?.upToDate.contains(key) == true { self?.settleBack(source) }
            } while self?.upToDate.contains(key) == true
                && (self?.model?.isAgentWorking(source) == true || self?.lists[key]?.gap != nil)
            self?.lapsing.remove(prompt.id)
            guard self?.upToDate.contains(key) == true,
                  let at = self?.lists[key]?.sending.firstIndex(where: { $0.id == prompt.id && $0.onItsWay }) else { return }
            if prompt.command {
                self?.lists[key]?.sending[at].inTerminal = true
            } else {
                self?.lists[key]?.sending[at].failed = true
            }
        }
    }

    func noteHeld(_ terminal: String, _ text: String, _ hold: PromptHold) {
        lists[terminal]?.hold(text, by: hold)
    }

    /// Puts away a prompt that didn't reach the agent.
    func dismissSending(_ terminal: String, _ id: UUID) {
        lists[terminal]?.sending.removeAll { $0.id == id }
    }

    /// Puts away a prompt the agent handed back.
    func dropSending(_ terminal: String, _ text: String) {
        lists[terminal]?.sending.removeAll { $0.text == text }
    }

    // MARK: Connection

    func handleConnectionReset() {
        upToDate.removeAll()
        pages.failAll()
        pins.failAll()
        films.failAll()
        modes.failAll()
        parts.failAll()
        pictures.failAll()
    }

    func deliverPage(reqId: String, _ page: ConversationPage?, error: String?) {
        pages.deliver(reqId: reqId, page, error: error)
    }

    func deliverPins(reqId: String, _ kept: [ConversationPin]?, error: String?) {
        pins.deliver(reqId: reqId, kept, error: error)
    }

    func deliverVideos(reqId: String, _ made: [AnswerVideo]?, error: String?) {
        films.deliver(reqId: reqId, made, error: error)
    }

    func deliverMode(reqId: String, _ mode: ConversationMode?, error: String?) {
        modes.deliver(reqId: reqId, mode, error: error)
    }

    func deliverDetail(reqId: String, _ loaded: [ConversationPart]?, error: String?) {
        parts.deliver(reqId: reqId, loaded, error: error)
    }

    func deliverImage(reqId: String, _ data: Data?, error: String?) {
        pictures.deliver(reqId: reqId, data, error: error)
    }
}
