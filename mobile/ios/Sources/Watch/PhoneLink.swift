import Foundation
import Observation
import WatchConnectivity

/// lpm Link on the iPhone, as the Watch reaches it: every request goes there and
/// the iPhone carries it to the Mac (`WatchRequest`). Until the iPhone answers,
/// the list is the one it left last time.
@Observable @MainActor
final class PhoneLink {
    private(set) var items: [WatchItem] = []
    private(set) var loading = false
    /// Why the list couldn't be fetched just now, in a sentence.
    private(set) var problem: String?

    @ObservationIgnored private let delegate = PhoneSessionDelegate()
    @ObservationIgnored private var activated = false
    @ObservationIgnored private var waiting: [CheckedContinuation<Void, Never>] = []

    init() {
        guard WCSession.isSupported() else { return }
        delegate.onActivated = { [weak self] in self?.noteActivated() }
        delegate.onContext = { [weak self] items in
            guard let self, !self.loading else { return }
            self.items = items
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
            self.items = items
            problem = nil
        } else {
            problem = reply.error
        }
    }

    /// Press `button` on `item`; nil when the Mac took it, else why not.
    func answer(_ item: WatchItem, _ button: WatchButton, text: String?) async -> String? {
        if let locked = await WristCheck.confirm() { return locked }
        let reply = await send(.answer(item: item.id, action: button.id, text: text))
        if let items = reply.items { self.items = items }
        return reply.error
    }

    func plan(_ text: String) async -> WatchReply {
        await send(.talkPlan(text: text))
    }

    func run(_ plan: WatchPlan) async -> WatchReply {
        if let locked = await WristCheck.confirm() { return .failed(locked) }
        return await send(.talkRun(plan: plan.id))
    }

    private func noteActivated() {
        activated = true
        waiting.forEach { $0.resume() }
        waiting = []
        if let items = WatchWire.decode(WatchReply.self, from: WCSession.default.receivedApplicationContext)?.items,
           self.items.isEmpty {
            self.items = items
        }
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

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        Task { @MainActor in self.onActivated?() }
    }

    func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
        guard let items = WatchWire.decode(WatchReply.self, from: context)?.items else { return }
        Task { @MainActor in self.onContext?(items) }
    }
}
