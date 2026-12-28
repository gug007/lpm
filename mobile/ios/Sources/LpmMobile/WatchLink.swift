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
    /// When each agent's answer from the Watch went, until its Mac says it went on.
    @MainActor private var answered: [String: Int] = [:]

    /// A paired Watch has lpm Link, so what a waiting agent asks is worth reading for it.
    static var hasWatch: Bool {
        guard WCSession.isSupported() else { return false }
        let session = WCSession.default
        return session.activationState == .activated && session.isPaired && session.isWatchAppInstalled
    }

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
            return await listed()
        case let .answer(item, action, text, asked):
            let error = await answer(item: item, action: action, text: text, asked: asked)
            var reply = await listed()
            reply.error = error
            return reply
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
        guard Self.hasWatch else { return }
        _ = await listed()
    }

    /// The list and the agents at work, also left with the Watch for when it next opens
    /// out of the iPhone's reach.
    @MainActor
    private func listed() async -> WatchReply {
        let agents = await knownAgents()
        let reply = WatchReply(items: await WatchItems.current(adding: demoAlerts(), agents: agents),
                               working: agents.working,
                               noMac: model?.demoMode != true && MacStore.load()?.macs.isEmpty == true ? true : nil)
        if Self.hasWatch { try? WCSession.default.updateApplicationContext(WatchWire.message(reply)) }
        return reply
    }

    /// Every Mac's agents as this iPhone knows them now. Only the open app's link is
    /// live: in the background iOS may have cut it without a word.
    @MainActor
    private func knownAgents() async -> WatchAgents {
        let demoMode = model?.demoMode == true
        let onScreen = UIApplication.shared.applicationState != .background && model?.client?.isVerifying != true
        let live = demoMode || onScreen ? model?.agentWidgetMac : nil
        let saved = await Task.detached(priority: .userInitiated) {
            (macs: AgentWidgetStore.load(), pushed: LiveActivityController.pushed())
        }.value
        // Demo Mode's rows can outlast it by a moment.
        let macs = saved.macs.filter { demoMode || $0.id != DemoServer.serverId }
        return WatchAgents(macs: macs, live: live, pushed: saved.pushed, answered: answered, now: Self.millis)
    }

    private static var millis: Int { Int(Date().timeIntervalSince1970 * 1000) }

    @MainActor
    private func answer(item: String, action: String, text: String?, asked: WatchQuestion?) async -> String? {
        if AgentAnswerAction(identifier: action) == .input, let text, AskWords.isTooLong(text) { return AskWords.tooLong }
        if WatchItems.isAgent(item) { return await answer(agent: item, action: action, text: text, asked: asked) }
        let center = UNUserNotificationCenter.current()
        let demo = demoAlerts()
        let note = await center.deliveredNotifications().first { $0.request.identifier == item }
        guard let content = note?.request.content ?? demo.first(where: { $0.shown.id == item })?.shown.content
        else { return "It was answered or cleared already." }
        guard !WatchItems.changed(asked, now: WatchItems.asked(content.userInfo)) else { return WatchQuestion.changed }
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
            if let note {
                outcome = await answers.send(answer, live: live, notification: note)
            } else {
                guard let sent = await model?.answerLive(answer) else { return WatchDemoItems.failure(nil) }
                outcome = sent
            }
            remember(outcome, of: answer)
        }
        return outcome.failure
    }

    /// The same for an agent that waits without a notification: what its row on the
    /// Agents widget was read from takes the answer.
    @MainActor
    private func answer(agent item: String, action: String, text: String?, asked: WatchQuestion?) async -> String? {
        guard let agent = await knownAgents().waiting.first(where: { WatchItems.id($0) == item }) else {
            return "It was answered or cleared already."
        }
        guard !WatchItems.changed(asked, now: agent.row.ask.map(WatchItems.asked) ?? WatchQuestion()) else {
            return WatchQuestion.changed
        }
        guard let button = agent.row.ask?.watchButtons.first(where: { $0.id == action }) else {
            return "That button isn't on it any more."
        }
        guard let answer = AgentAnswer(agent, action: action, text: text) else {
            return button.written ? "Write an answer first." : "That button isn't on it any more."
        }
        let outcome = await answers.send(answer, live: live)
        remember(outcome, of: answer)
        return outcome.failure
    }

    @MainActor
    private var live: ((AgentAnswer) async -> AgentAnswerSender.Outcome?)? {
        model.map { model in { answer in await model.answerLive(answer) } }
    }

    @MainActor
    private func remember(_ outcome: AgentAnswerSender.Outcome, of answer: AgentAnswer) {
        guard outcome == .sent, let macId = answer.serverId else { return }
        let now = Self.millis
        answered = answered.filter { now - $0.value < 60_000 }
        answered[WatchAgents.identity(macId, answer.project, answer.key)] = now
    }

    @MainActor
    private func demoAlerts() -> [WatchDemoItems.Alert] {
        guard let model, model.demoMode, let client = model.client else { return [] }
        return WatchDemoItems.alerts(client.demoWatchAlerts())
    }
}
