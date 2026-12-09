import Foundation

/// A tab passed between the phone and the computer: Show on <computer> brings lpm
/// forward there with the tab selected (`revealTab`), and the computer's Open on
/// <phone> opens a tab here.
extension AppModel {
    func wireRevealTab(_ c: LpmClient) {
        c.onOpenTab = { [weak self, weak c] project, id in
            guard let self, let c, c === self.client else { return }
            self.pendingNotificationTarget = NotificationOpenTarget(
                serverId: self.activeRecord?.serverId, project: project, terminal: id)
        }
    }

    /// What the tab menu's Show on item names: the computer, when it can bring a
    /// tab forward.
    var revealTabPlace: String? {
        guard client?.hostFeatures.contains(LpmClient.revealTabFeature) == true,
              let record = activeRecord else { return nil }
        return record.isAddressName ? record.noun : record.displayName
    }

    func revealOnMac(_ term: TerminalInfo) {
        guard revealTabPlace != nil else { return }
        Haptics.tap()
        client?.revealTerminal(project: term.project, id: term.id)
    }
}
