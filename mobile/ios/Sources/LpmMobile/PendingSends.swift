import Foundation

/// Requests made while the link is down or half-dead, delivered on the next
/// `ready`. iOS kills the socket seconds after backgrounding and the
/// heartbeat can take a while to notice, so the tap that comes right after
/// reopening the app (often the very send that exposes the dead socket)
/// would otherwise vanish silently. Live traffic (keystrokes, resizes,
/// subscriptions) is deliberately excluded: replaying stale input after a
/// reconnect is worse than dropping it, and subscriptions re-send on ready.
struct PendingSends {
    /// An answer to an agent's question, which can be taken back until it has left the phone.
    struct Answer: Equatable {
        let reqId: String
        /// The question it answers: only the latest answer to one goes out.
        let question: String

        /// Which terminal asks it (`AgentAnswer.question`).
        var terminal: String { String(question.prefix { $0 != "\u{0}" }) }
    }

    struct Frame: Equatable {
        let text: String
        var answer: Answer? = nil
    }

    static let most = 32

    private var frames: [Frame] = []
    /// The answers that haven't left the phone, queued or on their way out of it.
    private var unsent: [Answer] = []
    /// The latest answer given in each terminal, by its request.
    private var latest: [String: String] = [:]

    var isEmpty: Bool { frames.isEmpty }

    /// `frame` is about to go out or wait for the link; an earlier answer to the same
    /// question that hasn't left the phone never does.
    mutating func begin(_ frame: Frame) {
        guard let answer = frame.answer else { return }
        for old in unsent where old.question == answer.question { withdraw(old.reqId) }
        unsent.append(answer)
        latest[answer.terminal] = answer.reqId
    }

    /// Whether another answer was given in `terminal` after the one sent as `reqId`.
    func answered(_ terminal: String, since reqId: String) -> Bool {
        latest[terminal].map { $0 != reqId } ?? false
    }

    /// Queues `frame`, unless it was taken back meanwhile. False at the cap, where the new
    /// one is dropped rather than an older one, which could be an important one.
    mutating func queue(_ frame: Frame) -> Bool {
        if let answer = frame.answer, !unsent.contains(answer) { return true }
        guard frames.count < Self.most else {
            if let answer = frame.answer { unsent.removeAll { $0 == answer } }
            return false
        }
        frames.append(frame)
        return true
    }

    /// `frame` has left the phone.
    mutating func left(_ frame: Frame) {
        guard let answer = frame.answer else { return }
        unsent.removeAll { $0 == answer }
    }

    /// Takes back the answer sent as `reqId`; false when it has left the phone already.
    @discardableResult
    mutating func withdraw(_ reqId: String) -> Bool {
        guard holds(reqId) else { return false }
        unsent.removeAll { $0.reqId == reqId }
        frames.removeAll { $0.answer?.reqId == reqId }
        return true
    }

    /// Whether the answer sent as `reqId` is still on the phone.
    func holds(_ reqId: String) -> Bool { unsent.contains { $0.reqId == reqId } }

    /// Everything queued, to go out now.
    mutating func take() -> [Frame] {
        defer { frames = [] }
        return frames
    }

    mutating func clear() {
        frames = []
        unsent = []
    }
}
