import UIKit
import UserNotifications
import WatchConnectivity

/// lpm Link on the iPhone, answering lpm Link on the Watch (`WatchRequest`): who
/// needs you, a button pressed, Talk. An answer goes exactly as the same button
/// on the notification would, so it needs what that needs and leaves the
/// notification as that leaves it. The Watch's message may wake the app in the
/// background, with no live session at all.
final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()

    @MainActor weak var model: AppModel? {
        didSet { talk.model = model }
    }

    @MainActor private lazy var answers = AgentAnswerSender()
    @MainActor private lazy var jobAnswers = JobAnswerSender()
    @MainActor private lazy var talk = WatchTalk()

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil,
                                               queue: .main) { _ in
            Task { @MainActor in await WatchLink.shared.sync() }
        }
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}

    func sessionDidBecomeInactive(_ session: WCSession) {}

    /// The user switched watches: talk to the new one.
    func sessionDidDeactivate(_ session: WCSession) {
        session.activate()
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any],
                 replyHandler: @escaping ([String: Any]) -> Void) {
        guard let request = WatchWire.decode(WatchRequest.self, from: message) else {
            replyHandler(WatchWire.message(WatchReply.failed("Update lpm Link on your iPhone.")))
            return
        }
        Task { @MainActor in
            let reply = await self.handle(request)
            replyHandler(WatchWire.message(reply))
        }
    }

    @MainActor
    private func handle(_ request: WatchRequest) async -> WatchReply {
        let background = UIApplication.shared.beginBackgroundTask(withName: "lpm.watch")
        defer {
            if background != .invalid { UIApplication.shared.endBackgroundTask(background) }
        }
        switch request {
        case .list:
            return WatchReply(items: await listed())
        case let .answer(item, action, text):
            let error = await answer(item: item, action: action, text: text)
            return WatchReply(items: await listed(), error: error)
        case let .talkPlan(text):
            return await talk.plan(text)
        case let .talkRun(plan):
            return await talk.run(plan)
        case let .talkPick(plan, option):
            return talk.pick(plan, option: option)
        }
    }

    /// Leaves the current list with the Watch, for its complication and for when
    /// it next opens: when the app goes to the background, and when the Mac
    /// withdraws notifications while it's away.
    @MainActor
    func sync() async {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isWatchAppInstalled else { return }
        _ = await listed()
    }

    /// The list, also left with the Watch for when it next opens out of the
    /// iPhone's reach.
    @MainActor
    private func listed() async -> [WatchItem] {
        let items = await WatchItems.current(adding: demoAlerts())
        let session = WCSession.default
        if session.activationState == .activated, session.isPaired, session.isWatchAppInstalled {
            try? session.updateApplicationContext(WatchWire.message(WatchReply(items: items)))
        }
        return items
    }

    @MainActor
    private func answer(item: String, action: String, text: String?) async -> String? {
        let center = UNUserNotificationCenter.current()
        let demo = demoAlerts()
        let note = await center.deliveredNotifications().first { $0.request.identifier == item }
        guard let content = note?.request.content ?? demo.first(where: { $0.shown.id == item })?.shown.content
        else { return "It was answered or cleared already." }
        let offered = await center.notificationCategories().union(demo.compactMap(\.category))
            .first { $0.identifier == content.categoryIdentifier }?
            .actions.contains { $0.identifier == action } ?? false
        guard offered, WatchItems.answers(action) else { return "That button isn't on it any more." }
        let outcome: AgentAnswerSender.Outcome
        if AgentAlertAsk.isAnswer(action) {
            guard let answer = JobAnswer(content: content, action: action, text: text) else {
                return "Write an answer first."
            }
            guard let note else { return WatchDemoItems.failure(await model?.answerJobLive(answer) ?? nil) }
            let live = model.map { model in { (answer: JobAnswer) in await model.answerJobLive(answer) } }
            outcome = await jobAnswers.send(answer, live: live, notification: note)
        } else {
            guard let answer = AgentAnswer(userInfo: content.userInfo, action: action, text: text) else {
                return "Write an answer first."
            }
            guard let note else { return WatchDemoItems.failure(await model?.answerLive(answer) ?? nil) }
            let live = model.map { model in { (answer: AgentAnswer) in await model.answerLive(answer) } }
            outcome = await answers.send(answer, live: live, notification: note)
        }
        if case .failed(let reason) = outcome { return reason }
        return nil
    }

    @MainActor
    private func demoAlerts() -> [WatchDemoItems.Alert] {
        guard let model, model.demoMode, let client = model.client else { return [] }
        return WatchDemoItems.alerts(client.demoWatchAlerts())
    }
}
