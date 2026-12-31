import Foundation

/// The Talk button's one request, reached as `model.talk`: a sentence said or
/// typed, the plan the Mac makes of it (or its answer to a question), and the
/// run once that plan is approved. Nothing reaches `talkRun` that wasn't on
/// screen when Approve was tapped.
@Observable @MainActor
final class TalkStore {
    enum Phase: Equatable {
        case ask
        case planning
        case plan
        case answer
        case failed(unsupported: Bool, message: String)
    }

    /// The plan a change is being said to, kept while the change is said and
    /// made, so giving up on it goes back to the plan as it was.
    struct Base: Equatable {
        let text: String
        let plan: TalkPlan
        let candidates: [String]
        let tabs: [TalkTab]
    }

    static let dictationOwner = "talk"
    static let dictationHint = "talk"
    static let speechSource = "talk-answer"

    @ObservationIgnored weak var model: AppModel?

    /// The live Mac turns a sentence into a plan and runs it.
    private(set) var available = false
    /// The live Mac changes a plan by being told what to change.
    private(set) var changeOffered = false
    /// The sheet is up. Shut by Close, by a swipe down or by a run the Mac
    /// took, and either way a reply still on its way is dropped.
    var open = false {
        didSet { if oldValue && !open { leave() } }
    }
    private(set) var phase: Phase = .ask
    /// The sentence's field; the sentence the plan was made from once it's made.
    var text = ""
    var plan: TalkPlan?
    /// The projects the sentence could mean, when the plan names none.
    private(set) var candidates: [String] = []
    /// The agents' tabs open on the Mac, which a send plan may be changed to.
    private(set) var tabs: [TalkTab] = []
    private(set) var answer: TalkAnswer?
    /// Changes said to the plan since its sentence, in order, and what the last did.
    private(set) var changes: [String] = []
    private(set) var changed = ""
    private(set) var base: Base?
    private(set) var running = false
    private(set) var runError: String?
    /// The project whose screen is open, for `focus`.
    @ObservationIgnored var projectOnScreen: String?

    @ObservationIgnored private let plans = MacRequests<TalkPlanReply>(timeout: .seconds(120))
    @ObservationIgnored private let runs = MacRequests<TalkRunReply>(timeout: .seconds(30))
    /// Bumped whenever the request on screen is left, so a late reply is dropped.
    @ObservationIgnored private var turn = 0
    /// The sentence came from a take, so an answer to it is read aloud.
    @ObservationIgnored private var spoken = false

    private var sentence: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    var hasText: Bool { !sentence.isEmpty }
    /// A change to the plan is being said or made.
    var changing: Bool { base != nil }

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        available = features.contains(LpmClient.talkFeature)
        changeOffered = features.contains(LpmClient.talkChangeFeature)
    }

    func applyPlan(_ reply: TalkPlanReply) {
        plans.deliver(reqId: reply.reqId, reply, error: nil)
    }

    func applyRun(_ reply: TalkRunReply) {
        runs.deliver(reqId: reply.reqId, reply, error: nil)
    }

    func handleConnectionReset() {
        plans.failAll()
        runs.failAll()
    }

    // MARK: the sheet

    func begin() {
        reset()
        open = true
        model?.agentLaunch.loadOptions()
    }

    func close() {
        open = false
    }

    /// Cancel: a change on its way or being said goes back to the plan as it
    /// was; anything else closes the sheet.
    func cancel() {
        if let base, phase != .plan, phase != .answer { restore(base) } else { close() }
    }

    private func reset() {
        turn += 1
        phase = .ask
        text = ""
        plan = nil
        candidates = []
        tabs = []
        answer = nil
        changes = []
        changed = ""
        base = nil
        runError = nil
    }

    private func restore(_ base: Base) {
        turn += 1
        plans.failAll()
        model?.dictation.abandon(Self.dictationOwner)
        text = base.text
        plan = base.plan
        candidates = base.candidates
        tabs = base.tabs
        self.base = nil
        phase = .plan
    }

    private func leave() {
        turn += 1
        plans.failAll()
        runs.failAll()
        running = false
        model?.dictation.abandon(Self.dictationOwner)
        quiet()
    }

    /// Back to the field: the sentence again, or from a change that failed, the change.
    func editSentence() {
        phase = .ask
    }

    /// The same, said instead of typed: an empty field and a new take.
    func sayAgain() {
        text = ""
        phase = .ask
        dictate()
    }

    /// The plan stays as it is while a change to it is said, then made.
    func sayChange() {
        guard changeOffered, phase == .plan, !running, let plan else { return }
        base = Base(text: text, plan: plan, candidates: candidates, tabs: tabs)
        text = ""
        runError = nil
        phase = .ask
    }

    /// After an answer, an empty field, and a new take when the question was spoken.
    func askAgain() {
        quiet()
        let again = spoken
        reset()
        if again { dictate() }
    }

    /// A take's words go in the field and then to the Mac, as if Make a plan was tapped.
    func dictate() {
        model?.dictation.start(owner: Self.dictationOwner, hint: Self.dictationHint) { [weak self] words in
            guard let self, self.open, self.phase == .ask else { return }
            self.text = self.text.addingDictated(words)
            if !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { self.makePlan(spoken: true) }
        }
    }

    // MARK: to the Mac

    func makePlan(spoken: Bool = false) {
        let sentence = self.sentence
        guard phase == .ask, !sentence.isEmpty else { return }
        self.spoken = spoken
        phase = .planning
        let turn = self.turn
        let base = self.base
        let focus = self.focus
        Task {
            do {
                let reply = try await plans.request {
                    model?.client?.talkPlan(reqId: $0, text: sentence, focus: focus, current: base?.plan.trimmed)
                }
                guard turn == self.turn else { return }
                apply(reply, said: sentence, to: base)
            } catch {
                guard turn == self.turn else { return }
                phase = .failed(unsupported: false, message: error.localizedDescription)
            }
        }
    }

    private func apply(_ reply: TalkPlanReply, said: String, to base: Base?) {
        if let answer = reply.answer {
            self.answer = answer
            self.base = nil
            phase = .answer
            if spoken { read(answer) }
        } else if let plan = reply.plan {
            if let base {
                changes.append(said)
                changed = plan.changeSummary(from: base.plan)
                text = base.text
                self.base = nil
            } else {
                changes = []
                changed = ""
            }
            self.plan = plan
            candidates = reply.candidates
            tabs = reply.tabs
            runError = nil
            phase = .plan
        } else {
            phase = .failed(unsupported: reply.unsupported, message: reply.error)
        }
    }

    /// What the phone shows: the agent's tab in front, else the project's screen.
    var focus: TalkFocus {
        if let id = model?.headsUp.terminalOnScreen,
           let term = model?.terminals.values.lazy.flatMap({ $0 }).first(where: { $0.id == id }) {
            return TalkFocus(project: term.project, tab: term.cli.isEmpty ? "" : term.tabKey)
        }
        return TalkFocus(project: projectOnScreen ?? "", tab: "")
    }

    /// Talk from lpm Link on the Watch, on the live Mac: the requests the sheet sends,
    /// naming only what the Watch shows.
    func requestPlan(_ text: String) async throws -> TalkPlanReply {
        try await plans.request { model?.client?.talkPlan(reqId: $0, text: text, can: Wire.watchTalkCan) }
    }

    func requestRun(_ plan: TalkPlan) async throws -> TalkRunReply {
        try await runs.request { model?.client?.talkRun(reqId: $0, plan: plan) }
    }

    func approve() {
        guard phase == .plan, !running, let plan, plan.canRun else { return }
        guard model?.link.isReady == true else {
            runError = MacRequestError.disconnected.localizedDescription
            return
        }
        let sent = plan.trimmed
        running = true
        runError = nil
        let turn = self.turn
        Task {
            var failure: String?
            do {
                failure = try await runs.request { model?.client?.talkRun(reqId: $0, plan: sent) }.error
            } catch {
                failure = error.localizedDescription
            }
            guard turn == self.turn else { return }
            running = false
            runError = failure
            if failure == nil {
                Haptics.success()
                close()
            } else {
                Haptics.error()
            }
        }
    }

    /// A part dropped from a plan of several; the one left becomes the plan.
    func removePart(_ index: Int) {
        guard let plan else { return }
        let dropped = plan.dropping(part: index)
        self.plan = dropped.plan
        if let kept = dropped.candidates { candidates = kept }
    }

    // MARK: reading an answer aloud

    private func read(_ answer: TalkAnswer) {
        guard let speech = model?.speech else { return }
        let segments = SpeechText.segments(answer.say)
        guard !segments.isEmpty else { return }
        speech.read(id: Self.speechSource, title: "Talk", subtitle: answer.title, segments: segments)
    }

    private func quiet() {
        guard let speech = model?.speech, speech.isReading(Self.speechSource) else { return }
        speech.stop()
    }
}

extension AppModel {
    func wireTalk(_ c: LpmClient) {
        c.onTalkPlan = { [weak self, weak c] reply in
            guard let self, let c, c === self.client else { return }
            self.talk.applyPlan(reply)
        }
        c.onTalkRun = { [weak self, weak c] reply in
            guard let self, let c, c === self.client else { return }
            self.talk.applyRun(reply)
        }
    }
}
