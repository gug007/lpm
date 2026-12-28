import Foundation
import Observation
import WatchConnectivity
import WidgetKit

/// What became of a press.
enum AnswerOutcome: Equatable {
    case sent
    /// Not sent, and the notification is gone: nothing is left to press.
    case notSent(String)
    /// Not sent this time; its buttons still answer.
    case retry(String)
}

/// lpm Link on the iPhone, as the Watch reaches it: every request goes there and
/// the iPhone carries it to the Mac (`WatchRequest`). Until the iPhone answers,
/// the list is the one it left last time, saved with when it came.
@Observable @MainActor
final class PhoneLink {
    private(set) var items: [WatchItem] = []
    /// The agents at work as that list came, which grow old on their own clock.
    private(set) var working: WatchWorking?
    /// The iPhone has no Mac to hear from.
    private(set) var noMac = false
    /// When the iPhone sent the list.
    private(set) var updated: Date?
    private(set) var loading = false
    /// Why the list couldn't be fetched just now, in a sentence.
    private(set) var problem: String?
    /// WatchConnectivity has handed over what it held, so a background wake can end.
    @ObservationIgnored var onSettled: (() -> Void)?

    @ObservationIgnored private let delegate = PhoneSessionDelegate()
    @ObservationIgnored private var activated = false
    @ObservationIgnored private var waiting: [CheckedContinuation<Void, Never>] = []

    init() {
        if let saved = WatchGlance.load() {
            items = saved.items
            working = saved.working
            noMac = saved.noMac == true
            updated = saved.updated
        }
        guard WCSession.isSupported() else { return }
        delegate.onActivated = { [weak self] in self?.noteActivated() }
        delegate.onReachable = { [weak self] in
            Task { await self?.refresh() }
        }
        delegate.onContext = { [weak self] context in
            guard let self else { return }
            if !self.loading { self.keep(context) }
            self.onSettled?()
        }
        let session = WCSession.default
        session.delegate = delegate
        session.activate()
    }

    func refresh() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        let reply = await send(.list)
        if reply.items != nil {
            keep(reply)
            problem = nil
        } else {
            problem = reply.error
        }
    }

    /// Press `button` on `item`. A press that didn't go through leaves the item
    /// to press again only while the iPhone still lists it with that button and question.
    func answer(_ item: WatchItem, _ button: WatchButton, text: String?) async -> AnswerOutcome {
        if item.demo != true, let locked = await WristCheck.confirm() { return .retry(locked) }
        let reply = await send(.answer(item: item.id, action: button.id, text: text, asked: item.asked))
        keep(reply)
        guard let error = reply.error else { return .sent }
        let offered = items.contains {
            $0.id == item.id && $0.asked == item.asked && $0.buttons.contains { $0.id == button.id }
        }
        return offered ? .retry(error) : .notSent(error)
    }

    /// Whether the iPhone lists `item` with another question by now.
    func asksAnother(_ item: WatchItem) -> Bool {
        items.contains { $0.id == item.id && $0.asked != item.asked }
    }

    func plan(_ text: String) async -> WatchReply {
        await send(.talkPlan(text: text))
    }

    func pick(_ plan: WatchPlan, _ option: WatchOption) async -> WatchReply {
        await send(.talkPick(plan: plan.id, option: option.id))
    }

    func run(_ plan: WatchPlan) async -> WatchReply {
        if plan.demo != true, let locked = await WristCheck.confirm() { return .failed(locked) }
        return await send(.talkRun(plan: plan.id))
    }

    /// The list as the iPhone sent it, saved for the next launch and the
    /// complication, which redraws only when the list changed.
    /// A list the iPhone confirmed, even unchanged, is news for the complication:
    /// it stops showing an old list as old.
    private func keep(_ reply: WatchReply) {
        guard let items = reply.items else { return }
        let now = Date()
        let news = updated.map { last in
            now.timeIntervalSince(last) > 60 || noMac != (reply.noMac == true)
                || !WatchGlance(items: self.items, updated: last).shows(items)
        } ?? true
        self.items = items
        working = reply.working
        noMac = reply.noMac == true
        updated = now
        WatchGlance(items: items, updated: now, working: working, noMac: reply.noMac).save()
        if news { WidgetCenter.shared.reloadTimelines(ofKind: WatchGlance.widgetKind) }
    }

    private func noteActivated() {
        activated = true
        waiting.forEach { $0.resume() }
        waiting = []
        if updated == nil,
           let context = WatchWire.decode(WatchReply.self, from: WCSession.default.receivedApplicationContext),
           let items = context.items {
            self.items = items
            working = context.working
            noMac = context.noMac == true
        }
        onSettled?()
    }

    private func send(_ request: WatchRequest) async -> WatchReply {
        guard WCSession.isSupported() else { return .failed("This Watch can't reach an iPhone.") }
        if !activated {
            await withCheckedContinuation { waiting.append($0) }
        }
        let session = WCSession.default
        guard session.isReachable else { return .failed("Your iPhone isn't nearby.") }
        return await withCheckedContinuation { continuation in
            session.sendMessage(WatchWire.message(request), replyHandler: { reply in
                let decoded = WatchWire.decode(WatchReply.self, from: reply)
                continuation.resume(returning: decoded ?? .failed("Update lpm Link on your iPhone."))
            }, errorHandler: { error in
                continuation.resume(returning: .failed(Self.sentence(error)))
            })
        }
    }

    private nonisolated static func sentence(_ error: Error) -> String {
        switch (error as? WCError)?.code {
        case .notReachable: return "Your iPhone isn't nearby."
        case .messageReplyTimedOut: return "Your iPhone didn't answer in time."
        case .companionAppNotInstalled: return "Install lpm Link on your iPhone."
        default: return error.localizedDescription
        }
    }
}

/// WatchConnectivity's delegate, handing what it hears to `PhoneLink` on the
/// main actor.
private final class PhoneSessionDelegate: NSObject, WCSessionDelegate {
    var onActivated: (@MainActor () -> Void)?
    var onContext: (@MainActor (WatchReply) -> Void)?
    var onReachable: (@MainActor () -> Void)?

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        Task { @MainActor in self.onActivated?() }
    }

    /// The iPhone came back in reach, or became reachable a moment after
    /// activation, which an app just opened asks before.
    func sessionReachabilityDidChange(_ session: WCSession) {
        guard session.isReachable else { return }
        Task { @MainActor in self.onReachable?() }
    }

    func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
        guard let reply = WatchWire.decode(WatchReply.self, from: context), reply.items != nil else { return }
        Task { @MainActor in self.onContext?(reply) }
    }
}
