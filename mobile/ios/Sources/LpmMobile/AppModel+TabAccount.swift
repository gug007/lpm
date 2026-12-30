import Foundation

/// The tab menu's Claude Account: continuing a Claude tab's conversation on
/// another of the Mac's accounts, as the desktop's tab menu does.
extension AppModel {
    /// How long a move this phone asked for covers the tab before the Mac
    /// lists it.
    private static let accountMoveWait: TimeInterval = 10

    /// The Mac moves tabs between Claude accounts (`tabAccount`).
    var canSwitchTabAccounts: Bool {
        client?.hostFeatures.contains(LpmClient.tabAccountFeature) == true
    }

    /// Continue the tab's conversation on `account`, asking first about one an
    /// organization may pay for. The tab is covered at once, and for as long as
    /// the Mac lists it moving.
    func switchTerminalAccount(_ term: TerminalInfo, to account: ClaudeAccountInfo) {
        switchTerminalAccount(term, to: account.id, label: account.label)
    }

    func switchTerminalAccount(_ term: TerminalInfo, to account: String, label: String) {
        guard canSwitchTabAccounts, term.canSwitchAccount, account != term.claudeAccount else { return }
        askingFirst(account, in: projects.first { $0.name == term.project }, .conversation) { [weak self] in
            self?.moveTerminal(term, to: account, label: label)
        }
    }

    private func moveTerminal(_ term: TerminalInfo, to account: String, label: String) {
        Haptics.tap()
        accountMoves[term.id] = label
        client?.switchTerminalAccount(project: term.project, id: term.id, account: account)
        reloadTerminalsSoon(term.project)
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.accountMoveWait) { [weak self] in
            self?.accountMoves[term.id] = nil
        }
    }

    /// The tab that took `term`'s place moving to another account, once the
    /// project's list shows it.
    func movedTab(for term: TerminalInfo) -> TerminalInfo? {
        terminals[term.project]?.first { $0.switchedFrom == term.id }
    }

    /// The account a tab is moving to while it moves: as the Mac lists it, or as
    /// this phone just asked.
    func accountMove(for term: TerminalInfo) -> String? {
        term.switchingTo ?? accountMoves[term.id]
    }
}

/// A Claude tab stopped at a usage limit: its bar, and the ways on it offers.
extension AppModel {
    /// The Mac switches a stopped tab's model or continues it at the reset (`limitWays`).
    private var takesLimitWays: Bool {
        client?.hostFeatures.contains(LpmClient.limitWaysFeature) == true
    }

    /// The stop a terminal's bar shows: as the Mac lists it, unless put away here.
    func limitStop(for term: TerminalInfo) -> LimitStop? {
        guard let stop = term.limitStop, dismissedLimitStops[term.id] != stop.plain else { return nil }
        return takesLimitWays ? stop : stop.plain
    }

    /// The account a stopped tab can carry on with, where the Mac moves tabs between them.
    func limitOffer(for term: TerminalInfo, _ stop: LimitStop) -> LimitStop.Offer? {
        canSwitchTabAccounts && term.canSwitchAccount ? stop.offer : nil
    }

    /// Carry the conversation on with the model the stop names; the Mac drops the stop
    /// as the new turn starts.
    func continueWithModel(_ term: TerminalInfo) {
        Haptics.tap()
        client?.continueWithModel(project: term.project, id: term.id)
    }

    /// Have the Mac tell Claude to continue once its limit resets, here or in `all` the
    /// tabs that limit stopped.
    func continueAtReset(_ term: TerminalInfo, all: Bool = false) {
        Haptics.tap()
        client?.continueAtReset(project: term.project, id: term.id, all: all)
    }

    func cancelContinue(_ continues: LimitStop.Continues) {
        Haptics.tap()
        client?.queuedRemove(id: continues.id)
        let others = terminals.values.joined().compactMap(\.limitStop?.continues)
        keepAwake.release(continues.id, waiting: others.filter { $0.id != continues.id }.map(\.at))
    }

    /// Put the bar away here at once; the Mac drops the stop and lists the tab again.
    func dismissLimitStop(_ term: TerminalInfo) {
        Haptics.tap()
        dismissedLimitStops[term.id] = term.limitStop?.plain
        client?.dismissLimitStop(project: term.project, id: term.id)
    }
}
