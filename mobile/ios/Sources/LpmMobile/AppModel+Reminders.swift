import Foundation

extension AppModel {
    /// Whether a Waiting notification about `project` is heard, with these notification settings.
    func hearsWaiting(_ project: Project) -> Bool {
        ProjectNotifyLevel.hearsWaiting(enabled: notifyEnabled, waiting: notifyWaiting, levels: notifyProjectLevels,
                                        project: project.name, parent: project.isDuplicate ? project.parentName : nil)
    }

    /// Whether a wait in `project` can come back later: it's heard about as a
    /// Waiting push would be.
    func remindsAbout(_ project: String) -> Bool {
        guard let live = projects.first(where: { $0.name == project }) else {
            return ProjectNotifyLevel.hearsWaiting(enabled: notifyEnabled, waiting: notifyWaiting,
                                                   levels: notifyProjectLevels, project: project, parent: nil)
        }
        return hearsWaiting(live)
    }

    /// Bring back the wait a question card shows at the time picked; nil when it couldn't be set.
    func remindLater(_ read: AgentDialogRead, question: String, _ choice: RemindLater) async -> Date? {
        let project = projects.first { $0.name == read.project }
        let label = project.flatMap { $0.label.isEmpty ? nil : $0.label } ?? read.project
        let tab = terminals[read.project]?.first { $0.id == read.terminalId }?.label ?? ""
        let waiting = "Agent is waiting for you"
        return await AgentReminders.shared.remind(read, title: label,
                                                  subtitle: tab.isEmpty ? waiting : "\(tab) — \(waiting)",
                                                  question: question, serverId: activeRecord?.serverId,
                                                  demo: demoMode, choice)
    }

    /// A reminder about the live Mac whose wait its statuses show is over.
    func reminderIsOver(_ info: [AnyHashable: Any]) -> Bool {
        guard showsLive(serverId: info["serverId"] as? String), let reminder = PendingReminder(userInfo: info),
              let project = projects.first(where: { $0.name == reminder.project }) else { return false }
        return !PendingReminder.stale([reminder], live: PendingReminder.Live.entries(of: [project]),
                                      activeServerId: activeRecord?.serverId).isEmpty
    }
}
