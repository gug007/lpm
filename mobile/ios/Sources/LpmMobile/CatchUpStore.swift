import SwiftUI
import UIKit

/// Catch up: the unread replies read aloud one after another, with a reply by voice to
/// any of them. Lives on AppModel, so it goes on behind the Lock Screen; closing its
/// sheet ends it.
///
/// After each reply there's a moment in which play, on headphones or the Lock Screen,
/// starts a voice reply instead. It ends once the talking does, and its words are read
/// back, then sent unless play is pressed again. Where the microphone can't open behind
/// the Lock Screen, the voice asks for lpm to be opened, and listens once it is.
@Observable @MainActor
final class CatchUpStore: SpeechRun {
    enum Phase {
        case reading
        /// Read to the end: the next one starts by itself in a moment.
        case gap
        case listening
        /// The words wait to be sent.
        case reviewing
        case sending
        case finished
    }

    static let dictationOwner = "catch-up"
    /// Long enough to press play in, where that starts a reply.
    private static let pressGap: Duration = .seconds(4)
    private static let shortGap: Duration = .milliseconds(1200)
    /// How long the Mac has to make a reply's audio before the phone's voice reads it.
    private static let macVoiceTimeout: Duration = .seconds(20)

    @ObservationIgnored weak var model: AppModel?

    private(set) var open = false
    private(set) var phase: Phase = .reading
    private(set) var items: [CatchUpItem] = []
    private(set) var index = 0
    /// The reply being read, without the words that say whose it is.
    private(set) var sentences: [SpeechSegment] = []
    /// The Mac its replies go to; nil when it takes none from here.
    private(set) var server: String?
    var draft = ""
    /// Why the last reply didn't go.
    private(set) var failure: String?

    /// Heard to the end or answered.
    private(set) var heard: Set<String> = []
    /// Those the Mac hasn't been told of yet.
    @ObservationIgnored private var untold: [CatchUpItem] = []
    @ObservationIgnored private var mac: UUID?
    /// What follows a cue, in place of the reply's end.
    @ObservationIgnored private var afterCue: (() -> Void)?
    @ObservationIgnored private var timer: Task<Void, Never>?
    /// The reply under way was started with a button away from the screen.
    @ObservationIgnored private var handsFree = false
    @ObservationIgnored private var replyOnOpen = false
    /// The run waits for play, which then goes on rather than starting a reply.
    @ObservationIgnored private var halted = false
    @ObservationIgnored private var saidHow = false
    @ObservationIgnored private var macVoiceFailed = false
    /// Where in the reading a voice reply cut in; nil once it was read to the end.
    @ObservationIgnored private var leftAt: Int?
    @ObservationIgnored private let sender = AgentAnswerSender()
    /// Catch up goes on behind the Lock Screen while nothing plays.
    @ObservationIgnored private let hold = BackgroundHold("lpm.catch-up")

    private var speech: SpeechStore? { model?.speech }
    private var dictation: DictationStore? { model?.dictation }
    private var away: Bool { UIApplication.shared.applicationState == .background }

    var current: CatchUpItem? { items.indices.contains(index) ? items[index] : nil }
    var upNext: ArraySlice<CatchUpItem> { items.dropFirst(index + 1) }
    var canReply: Bool { server != nil }
    /// Some of the replies are still unread: skipped, or not on the phone to be read.
    var leftSome: Bool { items.contains { !heard.contains($0.id) } }
    var hasDraft: Bool { !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    /// The sentence being read, as its place in `sentences`.
    var sentence: Int? { phase == .reading ? speech?.segment.map { $0 - 1 } : nil }

    // MARK: the run

    func start() {
        guard let model, let speech else { return }
        items = model.catchUpItems()
        guard !items.isEmpty else { return }
        server = model.catchUpServer
        if mac != model.activeMacId { untold = [] }
        mac = model.activeMacId
        heard = []
        saidHow = false
        macVoiceFailed = false
        open = true
        speech.run = self
        Haptics.tap()
        read(0)
    }

    func close() {
        guard open else { return }
        open = false
        settle()
        dictation?.abandon(Self.dictationOwner)
        speech?.run = nil
        speech?.stop()
        items = []
        sentences = []
        hold.on = false
    }

    /// Play and pause, on the sheet.
    func togglePlay() {
        switch phase {
        case .reading: speech?.togglePause()
        case .gap: next()
        case .finished: replay()
        case .listening, .reviewing, .sending: break
        }
    }

    /// On to the next reply; this one stays unread.
    func skip() {
        dictation?.abandon(Self.dictationOwner)
        next()
    }

    /// This reply from its start, or the one before it when it has only just started.
    func replay() {
        dictation?.abandon(Self.dictationOwner)
        let justStarted = phase == .reading && (speech?.elapsed ?? 0) < 3
        read(justStarted ? max(0, index - 1) : min(index, items.count - 1))
    }

    private func read(_ i: Int, from start: Int = 0) {
        guard items.indices.contains(i), let speech, let model else { return }
        settle()
        index = i
        draft = ""
        failure = nil
        phase = .reading
        let item = items[i]
        sentences = item.sentences
        let opening = SpeechSegment(id: 0, blockID: -1, text: item.opening(saysEnd: sentences.isEmpty), pause: 0.4)
        let connected = if case .ready = model.connection { true } else { false }
        speech.read(id: "catch-up:\(item.id)", title: item.reply.row.title, subtitle: place,
                    segments: [opening] + sentences, from: start, onPhone: macVoiceFailed || !connected)
        hold.on = speech.isLoading
        guard speech.isLoading else { return }
        after(Self.macVoiceTimeout) { [weak self] in
            if self?.speech?.isLoading == true { self?.speechFailed() }
        }
    }

    /// "Catch up · 2 of 5", under the tab's title on the Lock Screen.
    private var place: String { "Catch up · \(index + 1) of \(items.count)" }

    private func next() {
        settle()
        refill()
        guard index + 1 < items.count else { return finish() }
        read(index + 1)
    }

    /// Takes in the replies that came meanwhile, and drops those read somewhere else.
    private func refill() {
        guard let model, model.activeMacId == mac, case .ready = model.connection,
              model.projectsLoaded, model.link.listAsOf == nil else { return }
        items = Self.queue(items, at: index, unread: model.catchUpItems())
    }

    /// The replies met so far, then those still waiting as they are now, then the new ones.
    static func queue(_ items: [CatchUpItem], at index: Int, unread: [CatchUpItem]) -> [CatchUpItem] {
        let met = items.prefix(index + 1)
        let waiting = items.dropFirst(index + 1).compactMap { item in unread.first { $0.id == item.id } }
        let known = Set((met + waiting).map(\.id))
        return met + waiting + unread.filter { !known.contains($0.id) }
    }

    private func finish() {
        phase = .finished
        cue("You're all caught up.") { [weak self] in
            guard let self else { return }
            self.speech?.clearNowPlaying()
            self.speech?.deactivateSession()
            self.hold.on = false
        }
    }

    private func settle() {
        timer?.cancel()
        timer = nil
        afterCue = nil
        replyOnOpen = false
        halted = false
    }

    private func after(_ delay: Duration, _ run: @escaping () -> Void) {
        timer?.cancel()
        timer = Task {
            try? await Task.sleep(for: delay)
            if !Task.isCancelled { run() }
        }
    }

    /// Says something of Catch up's own, in the phone's voice, then goes on.
    private func cue(_ words: String, then next: @escaping () -> Void) {
        hold.on = true
        speech?.read(id: "catch-up-cue", title: current?.reply.row.title ?? "Catch up", subtitle: place,
                     segments: [SpeechSegment(id: 0, blockID: -1, text: words, pause: 0)], onPhone: true)
        afterCue = next
    }

    // MARK: the voice

    func speechEnded() {
        if let afterCue {
            self.afterCue = nil
            return afterCue()
        }
        guard phase == .reading, let current else { return }
        if !sentences.isEmpty || current.reply.row.state == .error { noteHeard(current) }
        leftAt = nil
        phase = .gap
        let pressed = canReply && (away || speech?.hasHeadphones == true)
        guard pressed, !saidHow else { return wait(pressed) }
        saidHow = true
        cue("Press play to reply.") { [weak self] in self?.wait(true) }
    }

    private func wait(_ pressed: Bool) {
        hold.on = true
        speech?.showNowPlaying(title: current?.reply.row.title ?? "", subtitle: place, playing: false)
        after(pressed ? Self.pressGap : Self.shortGap) { [weak self] in self?.next() }
    }

    func speechFailed() {
        macVoiceFailed = true
        read(index)
    }

    func speechTaken() { close() }

    func speechInterrupted() {
        guard phase == .gap else { return }
        settle()
        halted = true
        hold.on = false
    }

    func remote(_ command: SpeechRemote) -> Bool {
        switch (command, phase) {
        case (.stop, _): close()
        case (_, .sending), (_, .finished): return false
        case (.next, _): skip()
        case (.previous, _): replay()
        case (.play, .reading): speech?.resume()
        case (.pause, .reading): speech?.pause()
        case (.toggle, .reading): speech?.togglePause()
        case (_, .gap): if halted { next() } else { reply(handsFree: true) }
        case (_, .listening): dictation?.stop()
        case (_, .reviewing):
            guard handsFree else { return false }
            // Pressed while the words are read back: they aren't sent.
            speech?.stop()
            settle()
            giveUp("Reply canceled.")
        }
        return true
    }

    // MARK: a reply by voice

    func reply(handsFree: Bool = false) {
        guard canReply, current != nil, let dictation, let speech else { return }
        if phase == .reading { leftAt = speech.segment }
        settle()
        self.handsFree = handsFree
        failure = nil
        guard !away || CatchUpTake.mayListenAway(speech) else { return askToOpen() }
        phase = .listening
        if handsFree { hold.on = true }
        dictation.start(owner: Self.dictationOwner, outOfSight: handsFree) { [weak self] words in
            self?.took(words)
        } failed: { [weak self] failure in
            guard let self else { return }
            guard self.handsFree else {
                // Stopped before the microphone opened: there's no notice to show.
                if self.dictation?.failure(Self.dictationOwner) == nil { self.cancelTake() }
                return
            }
            self.dictation?.abandon(Self.dictationOwner)
            if self.away, failure != .noSpeech { self.askToOpen() } else { self.giveUp(failure.message) }
        }
        guard dictation.isActive(Self.dictationOwner) else { return cancelReply() }
        speech.showNowPlaying(title: "Replying to \(current?.reply.row.title ?? "")", subtitle: place, playing: true)
        if handsFree { stopWhenQuiet(dictation) }
    }

    private func stopWhenQuiet(_ dictation: DictationStore) {
        let take = CatchUpTake()
        timer?.cancel()
        timer = Task {
            while !Task.isCancelled, phase == .listening, dictation.isActive(Self.dictationOwner) {
                if dictation.phase == .recording,
                   take.isOver(words: dictation.words(Self.dictationOwner), level: dictation.meter.level) {
                    return dictation.stop()
                }
                try? await Task.sleep(for: .milliseconds(100))
            }
        }
    }

    private func askToOpen() {
        phase = .gap
        halted = true
        cue("Open lpm to reply, or press play to go on.") { [weak self] in
            guard let self else { return }
            self.replyOnOpen = true
            self.speech?.showNowPlaying(title: "Open lpm to reply", subtitle: self.place, playing: false)
            self.hold.on = false
        }
    }

    /// No reply after all: says why, and leaves the moment in which play starts another.
    private func giveUp(_ why: String) {
        draft = ""
        phase = .gap
        cue(why) { [weak self] in self?.wait(true) }
    }

    /// The app is on screen again: the reply asked for from behind the Lock Screen.
    func appOpened() {
        guard open, replyOnOpen else { return }
        replyOnOpen = false
        Task {
            if await AppLock.shared.opened(), open, phase == .gap { reply() }
        }
    }

    private func took(_ words: String) {
        guard open, phase == .listening else { return }
        draft = draft.addingDictated(words)
        guard hasDraft || !handsFree else { return giveUp(DictationFailure.noSpeech.message) }
        phase = .reviewing
        guard handsFree else { return }
        cue("You said: \(draft). Press play to cancel.") { [weak self] in self?.send() }
    }

    func send() {
        guard let item = current, let model, let server, hasDraft, phase == .reviewing else { return }
        speech?.stop()
        settle()
        phase = .sending
        failure = nil
        hold.on = true
        let answer = AgentAnswer(to: item, server: server, text: draft)
        Task {
            let outcome = await sender.deliver(answer) { await model.answerLive($0) }
            guard open, phase == .sending, current?.id == item.id else { return }
            if let reason = outcome.failure {
                phase = .reviewing
                failure = "Not sent: \(reason)"
                Haptics.error()
                if handsFree { cue("Not sent. \(reason)") { [weak self] in self?.hold.on = false } }
                handsFree = false
                return
            }
            Haptics.success()
            noteHeard(item)
            phase = .gap
            if handsFree { cue("Sent.") { [weak self] in self?.next() } } else { next() }
        }
    }

    /// Drops the take; words kept from an earlier one stay to be sent.
    func cancelTake() {
        dictation?.abandon(Self.dictationOwner)
        if hasDraft { phase = .reviewing } else { cancelReply() }
    }

    /// Back to the reading, from where the reply cut in, or on to the next one.
    func cancelReply() {
        dictation?.abandon(Self.dictationOwner)
        if let leftAt { read(index, from: leftAt) } else { next() }
    }

    // MARK: what's been heard

    private func noteHeard(_ item: CatchUpItem) {
        guard heard.insert(item.id).inserted else { return }
        untold.append(item)
        tellMac()
    }

    /// Marks what was heard read, now or once the Mac is back.
    func tellMac() {
        guard !untold.isEmpty, let model, model.activeMacId == mac, model.markCaughtUp(untold) else { return }
        untold = []
    }
}
