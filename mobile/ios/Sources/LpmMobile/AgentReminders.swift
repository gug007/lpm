import UserNotifications

/// A reminder waiting to come back, as its notification request carries it.
struct PendingReminder: Equatable {
    let id: String
    let project: String
    let statusKey: String
    let status: String
    let ts: Int?
    let serverId: String?

    /// What a project's status entry said when the app last heard: the state and its report's time.
    struct Live: Equatable {
        let value: String
        let ts: Int

        /// Each of the projects' status entries, by project, then by key.
        static func entries(of projects: [Project]) -> [String: [String: Live]] {
            Dictionary(projects.map { project in
                (project.name, Dictionary(project.statusEntries.map { ($0.key, Live(value: $0.value, ts: $0.timestamp)) },
                                          uniquingKeysWith: { first, _ in first }))
            }, uniquingKeysWith: { first, _ in first })
        }
    }

    /// Reminders about a wait that's over: the project's statuses no longer hold the
    /// report it was set for. Only reminders from `activeServerId`, the Mac whose
    /// statuses these are, or with no Mac named, and only for the projects in `live`.
    static func stale(_ pending: [PendingReminder], live: [String: [String: Live]],
                      activeServerId: String?) -> [String] {
        pending.compactMap { reminder in
            guard let entries = live[reminder.project] else { return nil }
            if let serverId = reminder.serverId, serverId != activeServerId { return nil }
            guard let entry = entries[reminder.statusKey] else { return reminder.id }
            if !reminder.status.isEmpty, entry.value != reminder.status { return reminder.id }
            if let ts = reminder.ts, ts > 0, entry.ts != ts { return reminder.id }
            return nil
        }
    }
}

extension PendingReminder {
    init?(id: String, userInfo info: [AnyHashable: Any]) {
        guard RemindLater.isReminder(id), let reminder = PendingReminder(userInfo: info, id: id) else { return nil }
        self = reminder
    }

    /// The wait a notification's userInfo is about, under `id`.
    init?(userInfo info: [AnyHashable: Any], id: String = "") {
        guard let project = info["project"] as? String, let key = info["statusKey"] as? String,
              !key.isEmpty else { return nil }
        self.init(id: id, project: project, statusKey: key, status: info["status"] as? String ?? "",
                  ts: info["ts"] as? Int, serverId: (info["serverId"] as? String).flatMap { $0.isEmpty ? nil : $0 })
    }
}

/// The reminders "Remind me later" sets: local notifications that bring a wait
/// back at the time picked, with the buttons its notification had. One that the
/// app learns is over, from the Mac's statuses or a clear push, is withdrawn
/// before it can nag. Reached as `AgentReminders.shared`.
@MainActor @Observable
final class AgentReminders {
    static let shared = AgentReminders()

    /// When each pending reminder comes back, by its request id.
    private(set) var due: [String: Date] = [:]

    private init() {
        Task { await refresh() }
    }

    func refresh() async {
        let requests = await UNUserNotificationCenter.current().pendingNotificationRequests()
        var next: [String: Date] = [:]
        for request in requests where RemindLater.isReminder(request.identifier) {
            if let date = (request.trigger as? UNTimeIntervalNotificationTrigger)?.nextTriggerDate() {
                next[request.identifier] = date
            }
        }
        for reminder in inMemory {
            if let date = due[reminder.id], date > Date() { next[reminder.id] = date }
        }
        if next != due { due = next }
    }

    /// Demo Mode's reminders, kept only to say they're set: the sample Mac's waits
    /// never come back as notifications.
    private var inMemory: [PendingReminder] = []

    /// Bring back the wait a notification is about, as it is, at the time picked.
    func snooze(_ notification: UNNotification, _ choice: RemindLater, now: Date = Date()) async {
        let original = notification.request
        let info = original.content.userInfo
        guard let content = original.content.mutableCopy() as? UNMutableNotificationContent,
              let project = info["project"] as? String, let key = info["statusKey"] as? String else { return }
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [original.identifier])
        guard Self.allows(project: project, parent: nil) else { return }
        content.userInfo[RemindLater.marker] = true
        let id = RemindLater.identifier(serverId: info["serverId"] as? String, project: project, statusKey: key)
        await schedule(content, id: id, at: choice.date(from: now))
    }

    /// From a question card: a reminder of the wait it shows, opening its tab, whose
    /// own buttons set it again. Nil when it couldn't be set.
    func remind(_ read: AgentDialogRead, title: String, subtitle: String, question: String,
                serverId: String?, demo: Bool, _ choice: RemindLater, now: Date = Date()) async -> Date? {
        let at = choice.date(from: now)
        let id = RemindLater.identifier(serverId: serverId, project: read.project, statusKey: read.key)
        if demo {
            inMemory.removeAll { $0.id == id }
            inMemory.append(PendingReminder(id: id, project: read.project, statusKey: read.key, status: "Waiting",
                                            ts: read.ts, serverId: nil))
            due[id] = at
            return at
        }
        let center = UNUserNotificationCenter.current()
        if await center.notificationSettings().authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
        guard await center.notificationSettings().authorizationStatus != .denied else { return nil }
        let content = UNMutableNotificationContent()
        content.title = title
        content.subtitle = question.isEmpty ? "" : subtitle
        content.body = question.isEmpty ? subtitle : question
        content.threadIdentifier = read.project
        content.filterCriteria = read.project
        content.categoryIdentifier = RemindLater.category
        var info: [AnyHashable: Any] = [
            RemindLater.marker: true, "project": read.project, "target": "terminal",
            "terminalId": read.terminalId, "statusKey": read.key, "status": "Waiting", "ts": read.ts,
        ]
        if let serverId, !serverId.isEmpty { info["serverId"] = serverId }
        content.userInfo = info
        return await schedule(content, id: id, at: at) ? at : nil
    }

    @discardableResult
    private func schedule(_ content: UNMutableNotificationContent, id: String, at: Date) async -> Bool {
        let status = content.userInfo["status"] as? String ?? "Waiting"
        if QuietHours.load().quiets(status: status, at: at) {
            content.interruptionLevel = .passive
            content.sound = nil
        } else {
            content.interruptionLevel = .active
            content.sound = .default
        }
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, at.timeIntervalSinceNow), repeats: false)
        do {
            try await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content,
                                                                                    trigger: trigger))
        } catch {
            return false
        }
        due[id] = at
        return true
    }

    /// Withdraw the reminders the active Mac's statuses show are over.
    func withdrawStale(_ projects: [Project], activeServerId: String?) {
        guard !due.isEmpty || !inMemory.isEmpty else { return }
        let live = PendingReminder.Live.entries(of: projects)
        let gone = Set(PendingReminder.stale(inMemory, live: live, activeServerId: activeServerId))
        if !gone.isEmpty {
            inMemory.removeAll { gone.contains($0.id) }
            for id in gone { due[id] = nil }
        }
        Task {
            let pending = await Self.pending()
            let stale = PendingReminder.stale(pending, live: live, activeServerId: activeServerId)
            guard !stale.isEmpty else { return }
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: stale)
            for id in stale { due[id] = nil }
        }
    }

    /// Withdraw the reminders a clear push names: `identities` as `PushPayload.statusIdentity` has them.
    nonisolated static func withdraw(identities: Set<String>, serverId: String?) async {
        let stale = await pending().filter {
            identities.contains(PushPayload.statusIdentity(project: $0.project, statusKey: $0.statusKey))
                && PushPayload.serverIdsMatch($0.serverId, serverId)
        }.map(\.id)
        guard !stale.isEmpty else { return }
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: stale)
    }

    nonisolated private static func pending() async -> [PendingReminder] {
        await UNUserNotificationCenter.current().pendingNotificationRequests().compactMap {
            PendingReminder(id: $0.identifier, userInfo: $0.content.userInfo)
        }
    }

    /// What a Waiting push for the project would get: notifications on, the Waiting
    /// switch on, and the project (or the original a copy follows) not turned off.
    static func allows(project: String, parent: String?) -> Bool {
        let defaults = UserDefaults.standard
        let on = { (key: String) in defaults.object(forKey: key) as? Bool ?? true }
        return ProjectNotifyLevel.hearsWaiting(
            enabled: on(AppModel.notifyEnabledKey), waiting: on(AppModel.notifyWaitingKey),
            levels: defaults.dictionary(forKey: AppModel.notifyProjectsKey) as? [String: String] ?? [:],
            project: project, parent: parent
        )
    }
}
