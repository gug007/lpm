import Foundation

extension AppModel {
    /// Whether the icon counts waiting agents: only the Waiting notifications raise it
    /// while the app is closed, so it goes with them.
    var countsOnIcon: Bool { notifyEnabled && notifyWaiting && notifyCount }

    /// How many of the live Mac's agents wait for you, for the app icon: those a Waiting
    /// notification would come about. Nil for a Mac that wouldn't bring the number down
    /// while the app is closed.
    func iconCount(_ mac: AgentWidgetMac?) -> IconCount? {
        guard countsOnIcon, !demoMode, let mac, activeRecord?.via == nil,
              client?.hostFeatures.contains(LpmClient.iconCountFeature) == true else { return nil }
        let waiting = mac.rows.filter { $0.state == .needsYou && remindsAbout($0.project) }.count
        return IconCount(macId: mac.id, waiting: waiting)
    }

    struct IconCount: Equatable {
        let macId: String
        let waiting: Int
    }

    /// Another saved Mac's count, from its answer to this phone's registration.
    func noteIconCount(_ sent: AgentIconCount.Count, of localId: UUID) {
        guard !demoMode, let record = macs.first(where: { $0.localId == localId }) else { return }
        AgentIconCount.record(sent, from: agentWidgetId(record))
    }
}
