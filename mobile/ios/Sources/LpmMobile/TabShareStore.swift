import SwiftUI
import UIKit

/// The tabs the live Mac shares with other people, and the phone's changes to
/// them (PROTOCOL.md, Sharing a tab with someone). The Mac owns the shares and
/// pushes them whenever they change; this mirrors them, so a share made on the
/// desktop shows here and one made here shows there.
@Observable @MainActor
final class TabShareStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    private(set) var shares: [TabShare] = []
    /// The Mac shares tabs (`tabShare`).
    private(set) var available = false
    /// Changes on their way to the Mac.
    private var pending = 0
    var busy: Bool { pending > 0 }
    var error: String?
    /// The share Stop Sharing was tapped on, until the Mac says it ended. Asked
    /// for again on every reconnect: a request on a dropped link may never arrive.
    private(set) var stopping: TabShare?
    /// The tab whose link was just put on the clipboard.
    private(set) var copied: String?
    /// The tab whose Share sheet is open: the people at its door show there, not
    /// as cards.
    var openTerminal: String?
    /// When this phone last heard each guest type, by its own clock, as the
    /// desktop reads "Typing now" by its own.
    private(set) var typedAt: [String: Date] = [:]
    /// Cards swiped away here; those people keep waiting in the Share sheet.
    private var later: Set<String> = []
    @ObservationIgnored private var copyWhenMade: String?
    @ObservationIgnored private var copiedClear: Task<Void, Never>?

    static let typingFor: TimeInterval = 5
    private static let copiedFor: Duration = .milliseconds(2400)

    func share(for terminal: String) -> TabShare? {
        shares.first { $0.terminalId == terminal }
    }

    func typingNow(_ guest: ShareGuest, at now: Date) -> Bool {
        guard guest.connected, let at = typedAt[guest.id] else { return false }
        return now.timeIntervalSince(at) < Self.typingFor
    }

    /// Someone waiting or asking to type, oldest share first, then waiting before
    /// asking, as the desktop's corner cards come.
    var knocks: [ShareKnock] {
        shares.flatMap { s -> [ShareKnock] in
            guard s.terminalId != openTerminal else { return [] }
            return s.waiting.map { .join(s, $0) } + s.guests.filter(\.asked).map { .ask(s, $0) }
        }
        .filter { !later.contains($0.id) }
    }

    var shownKnock: ShareKnock? { knocks.first }

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        available = features.contains(LpmClient.tabShareFeature)
        guard available else {
            shares = []
            stopping = nil
            return
        }
        client?.sendShareRequest(Wire.tabShares())
        if let stopping { edit(stopping, "stop") }
    }

    func apply(_ list: [TabShare]) {
        shares = list
        if let stopping, !list.contains(where: { $0.id == stopping.id }) { self.stopping = nil }
        let open = Set(list.flatMap { s in s.waiting.map(\.id) + s.guests.filter(\.asked).map { "ask:\($0.id)" } })
        // A card put away for later comes back the next time that person asks.
        if !later.isSubset(of: open) { later.formIntersection(open) }
        let here = Set(list.flatMap { $0.guests.map(\.id) })
        if typedAt.keys.contains(where: { !here.contains($0) }) {
            typedAt = typedAt.filter { here.contains($0.key) }
        }
    }

    func changed(shares list: [TabShare]?, error: String?) {
        pending = max(0, pending - 1)
        self.error = error
        guard let list else {
            copyWhenMade = nil
            stopping = nil
            return
        }
        apply(list)
        if let terminal = copyWhenMade, let made = share(for: terminal) {
            copyWhenMade = nil
            copy(made)
        }
    }

    func typed(guest: String) {
        typedAt[guest] = Date()
    }

    func handleConnectionReset() {
        pending = 0
        copyWhenMade = nil
        error = nil
    }

    // MARK: to the Mac

    /// Share `term` (opening its sheet does), its link going on the clipboard
    /// once the Mac makes it, as the desktop's popover does.
    func start(_ term: TerminalInfo, project: String) {
        error = nil
        guard share(for: term.id) == nil, let client else { return }
        pending += 1
        copyWhenMade = term.id
        client.sendShareRequest(Wire.shareTab(project: project, id: term.id, label: term.label))
    }

    func copy(_ share: TabShare) {
        UIPasteboard.general.string = share.link
        copied = share.terminalId
        copiedClear?.cancel()
        copiedClear = Task { [weak self] in
            try? await Task.sleep(for: Self.copiedFor)
            guard !Task.isCancelled else { return }
            self?.copied = nil
        }
    }

    func stop(_ share: TabShare) {
        stopping = share
        // Off the link it waits for `noteReady`, rather than being sent twice.
        if model?.link.isReady == true { edit(share, "stop") }
    }

    func setCanType(_ share: TabShare, _ canType: Bool) {
        edit(share, "canType", ["canType": canType])
    }

    /// Let in, or deny, someone waiting. Let in, they may type as `canType`
    /// says, or else as the share lets new people.
    func respond(_ share: TabShare, _ waiting: ShareWaiting, allow: Bool, canType: Bool? = nil) {
        var fields: [String: Any] = ["request": waiting.id, "allow": allow]
        if let canType { fields["canType"] = canType }
        if allow { Haptics.success() }
        edit(share, "respond", fields)
    }

    func setGuestCanType(_ share: TabShare, _ guest: ShareGuest, _ canType: Bool) {
        edit(share, "guestCanType", ["guest": guest.id, "canType": canType])
    }

    func declineAsk(_ share: TabShare, _ guest: ShareGuest) {
        edit(share, "declineAsk", ["guest": guest.id])
    }

    func removeGuest(_ share: TabShare, _ guest: ShareGuest) {
        edit(share, "removeGuest", ["guest": guest.id])
    }

    func takeKeyboards(_ share: TabShare) { edit(share, "takeKeyboards") }

    func setAside(_ knock: ShareKnock) {
        later.insert(knock.id)
    }

    private func edit(_ share: TabShare, _ op: String, _ fields: [String: Any] = [:]) {
        error = nil
        guard let client else { return }
        pending += 1
        client.sendShareRequest(Wire.shareEdit(share: share.id, op: op, fields))
    }
}

extension AppModel {
    func wireTabShares(_ c: LpmClient) {
        c.onTabShares = { [weak self, weak c] list in
            guard let self, let c, c === self.client else { return }
            self.tabShares.apply(list)
        }
        c.onShareChange = { [weak self, weak c] list, error in
            guard let self, let c, c === self.client else { return }
            self.tabShares.changed(shares: list, error: error)
        }
        c.onShareTyped = { [weak self, weak c] guest in
            guard let self, let c, c === self.client else { return }
            self.tabShares.typed(guest: guest)
        }
    }
}
