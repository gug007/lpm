import UIKit
import UserNotifications

enum NotificationTargetKind: String {
    case project
    case terminal
    case automation
    case recap
    case changes
    case usage
    case keepAwake
    case disk
    case newTab
    case generate
    case signin
    case share
    case talk
}

struct NotificationOpenTarget: Equatable {
    let serverId: String?
    let project: String
    let kind: NotificationTargetKind
    let itemId: String?
    /// What the notification about a full disk said, for a Mac that can say no more.
    var diskNotice: DiskNotice?

    init?(userInfo: [AnyHashable: Any]) {
        let serverId = (userInfo["serverId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        let target = NotificationTargetKind(rawValue: userInfo["target"] as? String ?? "") ?? .project
        // The weekly recap, Usage, Keep awake, Talk, an `lpm generate` or
        // `lpm signin` request and someone at a shared tab's door belong to the
        // Mac, not to one of its projects.
        if [.recap, .usage, .keepAwake, .disk, .generate, .signin, .share, .talk].contains(target) {
            self.serverId = serverId
            self.project = ""
            self.kind = target
            self.itemId = target == .recap ? (userInfo["week"] as? String).flatMap { $0.isEmpty ? nil : $0 } : nil
            self.diskNotice = target == .disk ? DiskNotice(userInfo: userInfo) : nil
            return
        }
        guard let project = userInfo["project"] as? String, !project.isEmpty else { return nil }
        let itemId: String?
        switch target {
        case .terminal:
            itemId = (userInfo["terminalId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        case .automation:
            itemId = (userInfo["automationId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        case .project, .recap, .changes, .usage, .keepAwake, .disk, .newTab, .generate, .signin, .share, .talk:
            itemId = nil
        }
        self.serverId = serverId
        self.project = project
        self.kind = itemId == nil ? .project : target
        self.itemId = itemId
    }

    /// The review screen of the project a notification is about.
    init?(changesFor userInfo: [AnyHashable: Any]) {
        guard let project = userInfo["project"] as? String, !project.isEmpty else { return nil }
        self.serverId = (userInfo["serverId"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        self.project = project
        self.kind = .changes
        self.itemId = nil
    }

    init(serverId: String?, project: String, terminal: String?) {
        self.serverId = serverId
        self.project = project
        self.kind = terminal == nil ? .project : .terminal
        self.itemId = terminal
    }

    /// The project, with its New Tab sheet open.
    init(serverId: String?, newTabIn project: String) {
        self.serverId = serverId
        self.project = project
        self.kind = .newTab
        self.itemId = nil
    }

    /// Something that belongs to the Mac as a whole: its Keep awake, or Talk.
    init(serverId: String?, mac kind: NotificationTargetKind) {
        self.serverId = serverId
        self.project = ""
        self.kind = kind
        self.itemId = nil
    }
}

/// Bridges UIKit's remote-notification callbacks into the SwiftUI app: forwards the
/// APNs device token to the model, suppresses banners the live socket already shows
/// while foregrounded, and routes a notification tap to its destination.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    private(set) static weak var shared: AppDelegate?
    weak var model: AppModel?
    // The device token and a cold-launch notification tap can both arrive before
    // the model is attached; hold them and hand them over on attach.
    private var pendingToken: String?
    private var pendingTarget: NotificationOpenTarget?
    let answers = MainActor.assumeIsolated { AgentAnswerSender() }
    private let jobAnswers = MainActor.assumeIsolated { JobAnswerSender() }
    /// How an answer goes over the live session, while the app has one.
    @MainActor var answerLive: ((AgentAnswer) async -> AgentAnswerSender.Outcome?)? {
        model.map { model in { (answer: AgentAnswer) in await model.answerLive(answer) } }
    }
    @MainActor private var jobAnswerLive: ((JobAnswer) async -> AgentAnswerSender.Outcome?)? {
        model.map { model in { (answer: JobAnswer) in await model.answerJobLive(answer) } }
    }

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        WatchLink.shared.activate()
        MainActor.assumeIsolated {
            AgentAnswerSender.registerCategories()
            LiveAnswerIntent.handler = { [weak self] intent in
                guard let self else { return }
                await self.answers.sendFromLiveActivity(AgentAnswer(intent), live: self.answerLive)
            }
            wireWidgetAnswers()
            OpenLpmIntent.handler = { [weak self] place in
                guard let target = AppIntentPlaces.target(place) else { return }
                self?.open(target)
            }
        }
        Self.shared = self
        return true
    }

    /// The scene gets a delegate that hears icon quick actions; one that launched
    /// the app comes with the connection.
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let item = options.shortcutItem { _ = open(item) }
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = ShortcutSceneDelegate.self
        return config
    }

    /// Open what an icon quick action points at.
    func open(_ item: UIApplicationShortcutItem) -> Bool {
        guard let target = AppShortcuts.target(item) else { return false }
        MainActor.assumeIsolated { open(target) }
        return true
    }

    /// Open `target` once the model is attached: a quick action, a Siri or
    /// Shortcuts request, or a Control Center control.
    @MainActor func open(_ target: NotificationOpenTarget) {
        if let model { model.pendingNotificationTarget = target } else { pendingTarget = target }
    }

    func attach(_ model: AppModel) {
        self.model = model
        WatchLink.shared.model = model
        if let token = pendingToken { model.setApnsDeviceToken(token) }
        if let target = pendingTarget {
            model.pendingNotificationTarget = target
            pendingTarget = nil
        }
    }

    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        pendingToken = hex
        MainActor.assumeIsolated { model?.setApnsDeviceToken(hex) }
    }

    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: Error) {
        print("apns: registration failed: \(error.localizedDescription)")
    }

    /// Silent background push that withdraws delivered notifications: decrypts the
    /// blob and, if it carries a `clear` array, removes every delivered notification
    /// whose (project, statusKey) matches an entry, and puts the count it carries on
    /// the app icon. Fails safe to `.noData` on any garbage — this fires only for
    /// content-available pushes, so alert pushes (mutable-content only) never reach
    /// here.
    func application(_ application: UIApplication,
                     didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        guard let blob = userInfo["blob"] as? String,
              let payload = PushPayload.open(blob: blob),
              let clears = payload["clear"] as? [[String: Any]]
        else { completionHandler(.noData); return }

        let total = AgentIconCount.apply(push: payload)
        if let total { AgentIconCount.show(total) }
        let quiet = total == nil ? UIBackgroundFetchResult.noData : .newData

        let targets = Set(clears.compactMap { entry -> String? in
            guard let project = entry["project"] as? String,
                  let key = entry["key"] as? String else { return nil }
            return PushPayload.statusIdentity(project: project, statusKey: key)
        })
        guard !targets.isEmpty else { completionHandler(quiet); return }

        // The Mac this clear came from (absent on old Macs), so a clear only
        // withdraws notifications posted by the same Mac.
        let incomingServerId = payload["serverId"] as? String
        let moved = AgentWidgetStore.apply(clear: clears, serverId: incomingServerId)
        Task { await AgentReminders.withdraw(identities: targets, serverId: incomingServerId) }
        let center = UNUserNotificationCenter.current()
        center.getDeliveredNotifications { delivered in
            let ids = delivered.compactMap { note -> String? in
                let info = note.request.content.userInfo
                guard let project = info["project"] as? String,
                      let key = info["statusKey"] as? String,
                      targets.contains(PushPayload.statusIdentity(project: project, statusKey: key)),
                      PushPayload.serverIdsMatch(info["serverId"] as? String, incomingServerId)
                else { return nil }
                return note.request.identifier
            }
            // The Watch also lists an agent whose notification was cleared here.
            guard moved || !ids.isEmpty else { completionHandler(quiet); return }
            center.removeDeliveredNotifications(withIdentifiers: ids)
            Task { @MainActor in
                await WatchLink.shared.sync()
                completionHandler(.newData)
            }
        }
    }

    /// The open app shows its live Mac's statuses itself. A push only comes when
    /// the Mac has no socket to this phone: another saved Mac, or the live one
    /// while the link is down. That news is shown like it would be in the
    /// background, or nothing on the phone would show it at all.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        let info = notification.request.content.userInfo
        // The phone's own banners are meant for the open app, and so is a command's end
        // the Mac sent just as it was opened: nothing else here says it.
        if info[WaitingHeadsUp.marker] as? Bool == true {
            completionHandler([.banner, .list, .sound])
            return
        }
        // A reminder was asked for, so it shows while the app is open, unless the
        // wait it's about is over.
        if info[RemindLater.marker] as? Bool == true {
            let over = MainActor.assumeIsolated { model?.reminderIsOver(info) ?? false }
            completionHandler(over ? [] : [.banner, .list, .sound])
            return
        }
        let serverId = info["serverId"] as? String
        let shown = MainActor.assumeIsolated {
            model?.showsLive(serverId: serverId) ?? false
        }
        completionHandler(shown ? [] : [.banner, .list, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        // Remind me later: the same notification comes back at the time picked.
        if let choice = RemindLater(identifier: response.actionIdentifier) {
            MainActor.assumeIsolated {
                Task { @MainActor in
                    await AgentReminders.shared.snooze(response.notification, choice)
                    completionHandler()
                }
            }
            return
        }
        // A button answered an automation's question: send it the same way.
        if AgentAlertAsk.isAnswer(response.actionIdentifier) {
            guard let answer = JobAnswer(response: response) else {
                completionHandler()
                return
            }
            MainActor.assumeIsolated {
                let live = jobAnswerLive
                Task { @MainActor in
                    await jobAnswers.send(answer, live: live, notification: response.notification)
                    completionHandler()
                }
            }
            return
        }
        // A button answered the agent: send it and stay in the background.
        if AgentAnswerAction(identifier: response.actionIdentifier) != nil {
            guard let answer = AgentAnswer(response: response) else {
                completionHandler()
                return
            }
            MainActor.assumeIsolated {
                let live = answerLive
                Task { @MainActor in
                    let outcome = await answers.send(answer, live: live, notification: response.notification)
                    if outcome == .refused(AskWords.tooLong), let words = answer.text {
                        model?.keepWords(words, of: answer)
                    }
                    completionHandler()
                }
            }
            return
        }
        let userInfo = response.notification.request.content.userInfo
        // Retry on a share the Mac turned down sends it again once the app is up.
        if response.actionIdentifier == AppModel.shareRetryAction, let id = userInfo["shareId"] as? String {
            ShareInbox.retry(id: id)
            MainActor.assumeIsolated { model?.sendWaitingShares() }
            completionHandler()
            return
        }
        let opening = response.actionIdentifier == AgentAnswerSender.reviewChangesAction
            ? NotificationOpenTarget(changesFor: userInfo)
            : NotificationOpenTarget(userInfo: userInfo)
        if let target = opening {
            if model != nil {
                MainActor.assumeIsolated { model?.pendingNotificationTarget = target }
            } else {
                pendingTarget = target
            }
        }
        completionHandler()
    }
}
