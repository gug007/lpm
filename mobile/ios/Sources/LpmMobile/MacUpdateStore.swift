import Foundation

/// lpm on the live Mac: the release it runs, a newer one when there is one, and
/// an install of it there — started from this iPhone, another phone, or the Mac
/// itself. The Mac owns the install; this mirrors what it reports.
@Observable @MainActor
final class MacUpdateStore {
    enum State: Equatable {
        case checking
        /// Whole percent; -1 until the size is known.
        case downloading(Int)
        /// Replacing the app, past the point it can be cancelled.
        case installing
        /// The connection dropped mid-install: lpm is restarting there.
        case restarting
        /// Back on the new release.
        case updated(String)

        var inProgress: Bool {
            if case .updated = self { return false }
            return true
        }

        var cancellable: Bool {
            switch self {
            case .checking, .downloading: return true
            default: return false
            }
        }
    }

    /// A check asked for from the menu, until it turns up a release to offer.
    enum Lookup: Equatable {
        case checking
        case upToDate
        case failed(String)
    }

    @ObservationIgnored weak var model: AppModel?

    private(set) var version: String?
    private(set) var canUpdate = false
    /// The release the Mac could move to; nil while it is up to date.
    private(set) var newer: String?
    private(set) var state: State?
    private(set) var cancelling = false
    /// The bar was closed for this release, so it stays away until the next one.
    private(set) var dismissed: String?
    private(set) var lookup: Lookup?
    /// The Mac's agents keep running through the restart an update ends in.
    private(set) var keepsAgents = false
    /// What that restart would do now; nil from a Mac that predates it, which
    /// leaves the warning to `keepsAgents`.
    private(set) var impact: RestartImpact?
    /// The install waiting on the Mac for its work to finish.
    private(set) var scheduled: ScheduledUpdate?
    /// The update lpm on the Mac came back from.
    private(set) var landed: LandedUpdate?
    /// The one the bar tells about until it's closed: it stopped work there, or
    /// nobody watched it from this iPhone.
    private(set) var note: LandedUpdate?
    /// Waiting on the Mac's answer to Update When Done.
    private(set) var scheduling = false
    var error: String?

    /// What the Mac ran when the install began. Coming back on anything else is
    /// the update having landed.
    @ObservationIgnored private var from: String?
    /// The release that landed while this iPhone followed the install.
    @ObservationIgnored private var watched: String?
    @ObservationIgnored private var giveUp: DispatchWorkItem?
    @ObservationIgnored private var fade: DispatchWorkItem?
    @ObservationIgnored private var lookupFade: DispatchWorkItem?
    @ObservationIgnored private var recheck: DispatchWorkItem?
    /// The agents mid-task when the verdict was last asked for.
    @ObservationIgnored private var busySeen: [BusyAgentPlace]?

    /// How long a Mac restarting lpm has to come back before the bar stops
    /// saying so; the connection status explains the rest.
    private static let restartGrace: TimeInterval = 180
    private static let updatedFor: TimeInterval = 8
    private static let upToDateFor: TimeInterval = 5
    /// Agents change state in bursts; one look once they settle.
    private static let recheckAfter: TimeInterval = 1

    var canInstall: Bool {
        guard canUpdate, newer != nil else { return false }
        return state?.inProgress != true
    }

    var canCheck: Bool {
        canUpdate && lookup != .checking && state?.inProgress != true
    }

    var showsBar: Bool {
        if state != nil || error != nil || lookup != nil || note != nil { return true }
        guard canUpdate else { return false }
        if scheduled != nil { return true }
        guard let newer else { return false }
        return newer != dismissed
    }

    /// An update to offer now: nothing installing, and none waiting to.
    var offering: Bool { canInstall && scheduled == nil }

    /// The verdict's impact, with each action by the label its button shows.
    var verdictImpact: RestartImpact? {
        guard let impact, !impact.waits.isEmpty else { return impact }
        return impact.labeled(model?.projects ?? [])
    }

    /// The release the bar says the Mac was updated to, when nothing newer needs it.
    var updatedTo: String? {
        guard lookup == nil else { return nil }
        if case .updated(let release)? = state { return release }
        return state == nil && error == nil ? note?.to : nil
    }

    /// What the restart did, for the release it landed on; empty when nothing ran.
    func restartSummary(for release: String) -> String {
        [note, landed].compactMap { $0 }.first { $0.to == release }?.restart?.summary ?? ""
    }

    /// Where agents are mid-task now, which the restart an update ends in would
    /// cut off: nowhere on a Mac that keeps them running through it.
    var busyPlaces: [BusyAgentPlace] { keepsAgents ? [] : busyAgentPlaces(model?.projects ?? []) }

    // MARK: from the Mac

    func noteBuild(_ build: MacBuild?) {
        if let current = build?.version, let from, current != from, state?.inProgress == true {
            land(on: current)
        }
        version = build?.version
        canUpdate = build?.selfUpdate ?? false
        dismissed = UserDefaults.standard.string(forKey: dismissKey)
        note = canUpdate ? notes.unread(on: version) : nil
        if canUpdate {
            recheck?.cancel()
            model?.client?.updateCheck()
        } else {
            newer = nil
        }
    }

    func apply(_ check: MacUpdateCheck) {
        if let current = check.currentVersion { version = current }
        newer = check.updateAvailable ? check.latestVersion : nil
        keepsAgents = check.keepsAgents
        impact = check.restart
        scheduled = check.scheduled
        landed = check.landed
        if let landed, let kept = notes.take(landed, watched: watched == landed.to) { note = kept }
        if let version { notes.seen = version }
        busySeen = impact == nil ? nil : busyAgentPlaces(model?.projects ?? [])
        if lookup == .checking { answer(check) }
        apply(check.step, caughtUp: true)
    }

    func noteScheduled(_ scheduled: ScheduledUpdate?) {
        self.scheduled = scheduled
    }

    func scheduleAnswered(_ scheduled: ScheduledUpdate?, error: String?) {
        scheduling = false
        if let error {
            self.error = error
        } else if let scheduled {
            self.scheduled = scheduled
        }
    }

    func unscheduleAnswered() {
        scheduled = nil
    }

    /// The live Mac's projects changed. Agents starting or finishing there move
    /// what updating now would stop, so an offer asks the Mac again.
    func noteProjects() {
        guard offering, impact != nil, let busySeen else { return }
        if busyAgentPlaces(model?.projects ?? []) != busySeen { recheckSoon() }
    }

    /// Back on screen: what ran while the app was away may have changed.
    func noteForeground() {
        guard offering, impact != nil else { return }
        recheckSoon()
    }

    /// `caughtUp` is the Mac answering a reconnect: idle then means an install
    /// this phone was following ended while it was away.
    func apply(_ step: MacUpdateStep, caughtUp: Bool = false) {
        switch step.phase {
        case .checking: follow(.checking)
        case .downloading: follow(.downloading(step.progress))
        case .installing:
            cancelling = false
            follow(.installing)
        case .idle:
            guard let state, state.inProgress else { return }
            if caughtUp && (state == .installing || state == .restarting) {
                error = "The update didn't finish on \(model?.link.macLabel ?? "your \(MachineNoun.unknown)"). Try again."
            }
            settle()
        }
    }

    func finished(cancelled: Bool, error: String?) {
        if let error { self.error = error }
        if state?.inProgress == true { settle() }
    }

    func cancelAnswered(stopping: Bool) {
        if !stopping { cancelling = false }
    }

    func handleConnectionReset() {
        cancelling = false
        scheduling = false
        recheck?.cancel()
        clearLookup()
        guard state == .installing else { return }
        state = .restarting
        giveUp?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.state == .restarting else { return }
            self.settle()
        }
        giveUp = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.restartGrace, execute: work)
    }

    // MARK: from this iPhone

    /// Asks the Mac for the newest release now, past the hour it keeps an answer.
    func checkNow() {
        guard canCheck, let client = model?.client else { return }
        lookupFade?.cancel()
        error = nil
        lookup = .checking
        client.updateCheck(force: true)
    }

    func install() {
        guard canInstall, let client = model?.client else { return }
        clearLookup()
        error = nil
        from = version
        cancelling = false
        state = .checking
        client.updateInstall()
    }

    /// Update When Done: the Mac installs once the work the restart would stop
    /// has finished.
    func schedule() {
        guard offering, !scheduling, let client = model?.client else { return }
        clearLookup()
        error = nil
        scheduling = true
        client.updateSchedule()
    }

    func unschedule() {
        guard scheduled != nil else { return }
        model?.client?.updateUnschedule()
    }

    func cancel() {
        guard state?.cancellable == true, !cancelling else { return }
        cancelling = true
        model?.client?.updateCancel()
    }

    func dismiss() {
        if lookup != nil {
            clearLookup()
            return
        }
        if updatedTo != nil {
            closeNote()
            return
        }
        if error != nil {
            error = nil
            return
        }
        dismissed = newer
        UserDefaults.standard.set(newer, forKey: dismissKey)
    }

    // MARK: -

    private var macKey: String { model?.activeRecord?.serverId ?? model?.activeMacId?.uuidString ?? "" }
    private var dismissKey: String { "macUpdate.dismissed.\(macKey)" }
    private var notes: MacUpdateNotes { MacUpdateNotes(mac: macKey) }

    private func closeNote() {
        fade?.cancel()
        state = nil
        note = nil
        notes.markRead()
    }

    /// A release turned up brings the bar back even if it was closed for it.
    private func answer(_ check: MacUpdateCheck) {
        if let error = check.error {
            lookup = .failed(error)
        } else if newer != nil {
            lookup = nil
            dismissed = nil
            UserDefaults.standard.removeObject(forKey: dismissKey)
        } else {
            lookup = .upToDate
            let work = DispatchWorkItem { [weak self] in
                guard let self, self.lookup == .upToDate else { return }
                self.lookup = nil
            }
            lookupFade = work
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.upToDateFor, execute: work)
        }
    }

    private func recheckSoon() {
        recheck?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, self.offering, self.model?.link.isReady == true, let client = self.model?.client else {
                return
            }
            self.busySeen = busyAgentPlaces(self.model?.projects ?? [])
            client.updateCheck()
        }
        recheck = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.recheckAfter, execute: work)
    }

    private func clearLookup() {
        lookupFade?.cancel()
        lookup = nil
    }

    private func follow(_ next: State) {
        clearLookup()
        if from == nil { from = version }
        giveUp?.cancel()
        fade?.cancel()
        state = next
    }

    private func settle() {
        giveUp?.cancel()
        state = nil
        cancelling = false
        from = nil
    }

    private func land(on release: String) {
        settle()
        newer = nil
        scheduled = nil
        error = nil
        state = .updated(release)
        watched = model?.inForeground == false ? nil : release
        Haptics.success()
        let work = DispatchWorkItem { [weak self] in
            guard let self, case .updated = self.state else { return }
            self.state = nil
        }
        fade = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.updatedFor, execute: work)
    }
}
