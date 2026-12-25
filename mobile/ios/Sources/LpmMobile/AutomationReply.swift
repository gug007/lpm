import Foundation

/// A message a conversation waits on an answer to. `text` is empty when it carries
/// an answer, which its question already shows.
struct AutomationReply: Equatable {
    let text: String
    let follows: Int
}

/// The conversation the run going now is a reply in; nil for a fresh run.
func automationThread(answeredBy run: AutomationLiveRun?, in threads: [AutomationThread]) -> AutomationThread? {
    guard let follows = run?.follows else { return nil }
    return threads.first { $0.entries.contains { $0.at == follows } }
}

/// What a conversation can see of its reply right now.
struct AutomationReplyScene: Equatable {
    /// The reply the Mac says is being answered here, whoever sent it.
    let live: AutomationReply?
    /// Whether a run that may be this conversation's is going.
    let running: Bool
    let messages: Int
    let answered: Set<Int>
    let historyReads: Int

    init(thread: AutomationThread?, here: AutomationRunHere, historyReads: Int) {
        let run = automationThread(answeredBy: here.run, in: thread.map { [$0] } ?? []) == nil ? nil : here.run
        live = run.flatMap { run in run.follows.map { AutomationReply(text: run.question, follows: $0) } }
        // An older Mac doesn't say which conversation its run is in.
        running = live != nil || (here.running && here.run == nil)
        messages = thread?.entries.count ?? 0
        answered = Set(thread?.replies.compactMap(\.follows) ?? [])
        self.historyReads = historyReads
    }
}

/// The reply a conversation shows at its end, once: from when it's sent until its
/// answer is part of the history, or the run ended without one. The Mac says which
/// one is under way; what was sent from here fills in before it does, and for an
/// older Mac that never says.
struct AutomationReplyWatch: Equatable {
    private var sent: AutomationReply?
    private var sentAfter = 0
    private var last: AutomationReply?
    private var sawRun = false
    /// How often the history had been read when the run ended.
    private var readsAtEnd: Int?

    mutating func send(_ text: String, after thread: AutomationThread) {
        self = AutomationReplyWatch()
        sent = AutomationReply(text: text, follows: thread.tail.at)
        sentAfter = thread.entries.count
    }

    mutating func fail() { sent = nil }

    /// Takes note of each change. A reply that just ended stays until its entry is
    /// read, or a read since then shows there is none.
    mutating func see(_ scene: AutomationReplyScene) {
        if let live = scene.live { last = live }
        if scene.running {
            sawRun = true
            readsAtEnd = nil
        } else if sawRun {
            let reads = readsAtEnd ?? scene.historyReads
            readsAtEnd = reads
            if scene.historyReads > reads { self = AutomationReplyWatch() }
        }
        if let waiting = sent ?? last, scene.live == nil, landed(waiting, in: scene) {
            self = AutomationReplyWatch()
        }
    }

    func reply(in scene: AutomationReplyScene) -> AutomationReply? {
        guard let waiting = scene.live ?? sent ?? last, !landed(waiting, in: scene) else { return nil }
        return waiting
    }

    private func landed(_ reply: AutomationReply, in scene: AutomationReplyScene) -> Bool {
        scene.answered.contains(reply.follows)
            || (scene.live == nil && reply == sent && scene.messages > sentAfter)
    }
}

/// When the reply box opens again: shorter than the desktop's words, to fit a phone's one line.
func automationOtherRunHint(_ run: AutomationLiveRun) -> String {
    run.follows == nil ? "Reply when the newer run ends"
        : "Reply when the other reply ends"
}

func automationOtherRunTitle(_ run: AutomationLiveRun) -> String {
    run.follows == nil ? "A newer run is going." : "A reply to another run is going."
}
