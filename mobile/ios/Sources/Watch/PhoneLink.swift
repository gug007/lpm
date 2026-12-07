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
            updated = saved.updated
        }
        guard WCSession.isSupported() else { return }
        delegate.onActivated = { [weak self] in self?.noteActivated() }
        delegate.onReachable = { [weak self] in
            Task { await self?.refresh() }
        }
        delegate.onContext = { [weak self] items in
            guard let self else { return }
            if !self.loading { self.keep(items) }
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
        if let items = reply.items {
            keep(items)
            problem = nil
        } else {
            problem = reply.error
        }
    }

    /// Press `button` on `item`. A press that didn't go through leaves the item
    /// to press again only while the iPhone still lists it.
    func answer(_ item: WatchItem, _ button: WatchButton, text: String?) async -> AnswerOutcome {
        if let locked = await WristCheck.confirm() { return .retry(locked) }
        let reply = await send(.answer(item: item.id, action: button.id, text: text))
        if let items = reply.items { keep(items) }
        guard let error = reply.error else { return .sent }
        return items.contains { $0.id == item.id } ? .retry(error) : .notSent(error)
    }

    func plan(_ text: String) async -> WatchReply {
        await send(.talkPlan(text: text))
    }

    func pick(_ plan: WatchPlan, _ option: WatchOption) async -> WatchReply {
        await send(.talkPick(plan: plan.id, option: option.id))
    }

    func run(_ plan: WatchPlan) async -> WatchReply {
        if let locked = await WristCheck.confirm() { return .failed(locked) }
        return await send(.talkRun(plan: plan.id))
    }

    /// The list as the iPhone sent it, saved for the next launch and the
    /// complication, which redraws only when the list changed.
    /// A list the iPhone confirmed, even unchanged, is news for the complication:
    /// it stops showing an old list as old.
    private func keep(_ items: [WatchItem]) {
        let now = Date()
        let news = items != self.items || updated.map { now.timeIntervalSince($0) > 60 } ?? true
        self.items = items
        updated = now
        WatchGlance(items: items, updated: now).save()
        if news { WidgetCenter.shared.reloadTimelines(ofKind: WatchGlance.widgetKind) }
    }

    private func noteActivated() {
        activated = true
        waiting.forEach { $0.resume() }
        waiting = []
        if updated == nil,
           let items = WatchWire.decode(WatchReply.self, from: WCSession.default.receivedApplicationContext)?.items {
            self.items = items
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
    var onContext: (@MainActor ([WatchItem]) -> Void)?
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
        guard let items = WatchWire.decode(WatchReply.self, from: context)?.items else { return }
        Task { @MainActor in self.onContext?(items) }
    }
}
