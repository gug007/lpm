import Foundation
import UserNotifications

/// "Tell Me When It Finishes", reached as `model.tellWhen`: what runs in the plain
/// terminals open here, and what the Mac will tell this phone the end of. The Mac
/// watches and tells, once: as a notification, or here while the app is open.
@Observable @MainActor
final class TellWhenStore {
    @ObservationIgnored weak var model: AppModel?
    /// Says what can't be a notification, over the terminal or the run's sheet.
    @ObservationIgnored var say: @MainActor (_ title: String, _ message: String) -> Void = TopAlert.show
    private var client: LpmClient? { model?.client }

    /// What runs in each plain terminal, by terminal id.
    private(set) var runs: [String: TerminalRun] = [:]
    /// What the Mac will tell of, by `TellWhenWait.id`.
    private(set) var waits: [String: TellWhenWait] = [:]

    var available: Bool { client?.hostFeatures.contains(LpmClient.tellWhenFeature) == true }

    /// The command this terminal's menu offers to tell of: never an agent, which
    /// says itself when it finishes.
    func run(in term: TerminalInfo) -> TerminalRun? {
        available && term.cli.isEmpty ? runs[term.id] : nil
    }

    func isArmed(_ id: String) -> Bool { waits[id] != nil }

    func tell(_ run: TerminalRun, in term: TerminalInfo) {
        arm(TellWhenWait(id: term.id, project: term.project, name: run.name))
        client?.tellWhen(project: term.project, terminal: term.id, run: run.run)
    }

    func tell(_ run: BackgroundRunInfo) {
        arm(TellWhenWait(id: run.runId, project: run.project, name: run.label))
        client?.tellWhen(project: run.project, runId: run.runId, label: run.label)
    }

    func cancel(terminal: String) {
        waits[terminal] = nil
        client?.tellWhenCancel(terminal: terminal)
    }

    func cancel(runId: String) {
        waits[runId] = nil
        client?.tellWhenCancel(runId: runId)
    }

    private func arm(_ wait: TellWhenWait) {
        waits[wait.id] = wait
        Haptics.tap()
        askToNotify()
    }

    func noteReady(features: Set<String>) {
        guard features.contains(LpmClient.tellWhenFeature) else {
            waits = [:]
            return
        }
        client?.requestTellWhenList()
    }

    /// The Mac keeps its list through a lost connection, and says what runs again
    /// once the terminal is open on the new one.
    func handleConnectionReset() { runs = [:] }

    func apply(terminal: String, run: TerminalRun?) { runs[terminal] = run }

    func apply(_ list: [TellWhenWait]) {
        waits = Dictionary(list.map { ($0.id, $0) }, uniquingKeysWith: { $1 })
    }

    func apply(_ answer: TellWhenAnswer) {
        if let error = answer.error {
            waits[answer.id] = nil
            Haptics.error()
            say("Couldn't complete that", error)
        } else if let over = answer.over {
            waits[answer.id] = nil
            if !over.isEmpty { say(Self.headsUp, over) }
        }
    }

    func apply(_ news: TellWhenNews) {
        waits[news.id] = nil
        guard !news.body.isEmpty else { return }
        let serverId = model?.activeRecord?.serverId
        let demo = model?.demoMode == true
        Task {
            if !demo, await Self.canNotify() {
                Self.post(news, serverId: serverId)
            } else {
                say(Self.headsUp, news.body)
            }
        }
    }

    private static let headsUp = "Heads up"

    private static func canNotify() async -> Bool {
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        return status != .notDetermined && status != .denied
    }

    /// Demo Mode has nothing to send while the app is closed, so it never asks.
    private func askToNotify() {
        guard let model, !model.demoMode else { return }
        Task {
            switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
            case .notDetermined: model.allowNotifications()
            case .denied:
                say(Self.headsUp, "Allow notifications for lpm Link in Settings to be told while the app is closed.")
            default: break
            }
        }
    }

    private static func post(_ news: TellWhenNews, serverId: String?) {
        let content = UNMutableNotificationContent()
        content.title = news.title
        content.body = news.body
        content.threadIdentifier = news.project
        if !QuietHours.load().quiets(status: "", at: Date()) { content.sound = .default }
        var info: [AnyHashable: Any] = [WaitingHeadsUp.marker: true, "project": news.project]
        if let terminal = news.terminalId {
            info["target"] = "terminal"
            info["terminalId"] = terminal
        }
        if let serverId, !serverId.isEmpty { info["serverId"] = serverId }
        content.userInfo = info
        UNUserNotificationCenter.current().add(
            UNNotificationRequest(identifier: "lpm.inapp.tellWhen.\(news.id)", content: content, trigger: nil))
    }
}

extension AppModel {
    func wireTellWhen(_ c: LpmClient) {
        c.onTellWhen = { [weak self, weak c] event in
            guard let self, let c, c === self.client else { return }
            switch event {
            case .run(let terminal, let run): self.tellWhen.apply(terminal: terminal, run: run)
            case .waits(let waits): self.tellWhen.apply(waits)
            case .answer(let answer): self.tellWhen.apply(answer)
            case .news(let news): self.tellWhen.apply(news)
            }
        }
    }
}
