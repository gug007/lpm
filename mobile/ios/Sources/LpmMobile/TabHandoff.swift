import SwiftUI

/// Handoff for an open tab: another iPhone or iPad on the same Apple Account,
/// paired with the same computer, picks it up from its Dock or app switcher and
/// opens the same tab.
enum TabHandoff {
    static let activityType = "cx.lpm.mobile.tab"

    static func target(_ activity: NSUserActivity) -> NotificationOpenTarget? {
        guard let info = activity.userInfo,
              let serverId = info["serverId"] as? String, !serverId.isEmpty,
              let project = info["project"] as? String, !project.isEmpty,
              let id = info["terminalId"] as? String, !id.isEmpty else { return nil }
        return NotificationOpenTarget(serverId: serverId, project: project, terminal: id)
    }

    static func fill(_ activity: NSUserActivity, serverId: String, term: TerminalInfo) {
        activity.title = term.label
        activity.isEligibleForHandoff = true
        activity.isEligibleForSearch = false
        activity.isEligibleForPrediction = false
        activity.userInfo = ["serverId": serverId, "project": term.project, "terminalId": term.id]
    }
}

extension View {
    /// Offer the tab on screen to Handoff.
    func tabHandoff(_ term: TerminalInfo) -> some View {
        modifier(TabHandoffActivity(term: term))
    }
}

private struct TabHandoffActivity: ViewModifier {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo

    func body(content: Content) -> some View {
        let serverId = model.demoMode ? nil : model.activeRecord?.serverId
        content.userActivity(TabHandoff.activityType, isActive: serverId != nil) { activity in
            TabHandoff.fill(activity, serverId: serverId ?? "", term: term)
        }
    }
}
