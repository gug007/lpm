import Foundation
import UIKit

/// The other machines saved on this phone that are ticked in the title menu,
/// kept connected while the projects list is on screen, so each one's projects
/// and agents list as a section under the live Mac's own. A link only
/// reads the project list: it subscribes to no terminal and takes control of
/// nothing, and it tells its Mac the phone is away, so that Mac still sends
/// its notifications.
@Observable @MainActor
final class PairedMachineFeeds {
    enum State: Equatable { case connecting, ready, offline }

    struct Feed {
        var projects: [Project]?
        var state: State = .connecting
    }

    private static let showedAllKey = "lpm.allMachines"
    private static let shownKey = "lpm.shownMachines"
    private static let hiddenKey = "lpm.hiddenMachines"

    /// Show All Machines as it was left, from before machines were ticked one by one.
    let showedAll = UserDefaults.standard.bool(forKey: showedAllKey)

    /// The machines ticked in the title menu, and the ones cleared there. A
    /// machine in neither shows as it did before there was a choice.
    var shown = ids(shownKey) {
        didSet { UserDefaults.standard.set(shown.map(\.uuidString), forKey: Self.shownKey) }
    }
    var hidden = ids(hiddenKey) {
        didSet { UserDefaults.standard.set(hidden.map(\.uuidString), forKey: Self.hiddenKey) }
    }

    private static func ids(_ key: String) -> Set<UUID> {
        Set((UserDefaults.standard.stringArray(forKey: key) ?? []).compactMap { UUID(uuidString: $0) })
    }
    private(set) var feeds: [UUID: Feed] = [:]

    @ObservationIgnored private var links: [UUID: FeedLink] = [:]
    @ObservationIgnored private var wanted: [MacRecord] = []
    @ObservationIgnored private var listShown = false
    @ObservationIgnored private var listsUp = 0
    @ObservationIgnored private var leaving: DispatchWorkItem?

    /// How long the links stay up after the list goes off screen, for a quick look
    /// at a project and back.
    private static let leaveGrace: TimeInterval = 30

    /// Keep `records` listed: connected while the list is on screen.
    func keep(_ records: [MacRecord]) {
        wanted = records
        connect()
    }

    /// A projects list came on screen or went off it. With none on screen, the
    /// links close after a grace, and each section keeps what its machine last
    /// listed until a list is back and it answers again.
    func listAppeared(_ appeared: Bool) {
        listsUp = max(0, listsUp + (appeared ? 1 : -1))
        leaving?.cancel()
        leaving = nil
        guard listsUp == 0 else {
            listShown = true
            connect()
            return retryNow()
        }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.leaving = nil
            self.listShown = false
            self.connect()
        }
        leaving = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.leaveGrace, execute: work)
    }

    /// Connect exactly the machines the list shows now, opening the new ones and
    /// closing the rest.
    private func connect() {
        let listed = Dictionary(wanted.map { ($0.localId, $0) }, uniquingKeysWith: { a, _ in a })
        let live = listShown ? listed : [:]
        for (id, link) in links where live[id] == nil {
            link.stop()
            links[id] = nil
        }
        for id in feeds.keys where listed[id] == nil {
            feeds[id] = nil
        }
        for (id, record) in live where links[id] == nil {
            guard let credential = Keychain.load(for: id) else { continue }
            feeds[id] = Feed(projects: feeds[id]?.projects)
            let link = FeedLink(record: record, credential: credential) { [weak self] update in
                self?.apply(id, update)
            }
            links[id] = link
            link.start()
        }
    }

    /// The phone came back on screen: links waiting out a failure try again now.
    func retryNow() {
        for link in links.values { link.retryNow() }
    }

    private func apply(_ id: UUID, _ update: FeedLink.Update) {
        guard links[id] != nil else { return }
        var feed = feeds[id] ?? Feed()
        switch update {
        case .state(let state):
            feed.state = state
        case .projects(let projects):
            feed.projects = projects
            feed.state = .ready
        }
        feeds[id] = feed
    }
}

/// One saved machine's read-only link: find an address that answers, connect,
/// ask for the projects and ask again whenever they or their agents change.
@MainActor
private final class FeedLink {
    enum Update {
        case state(PairedMachineFeeds.State)
        case projects([Project])
    }

    private static let probeTimeout: TimeInterval = 6
    private static let retryDelays: [Double] = [5, 15, 30, 60]
    private static let refreshDelay: Double = 0.4

    private let record: MacRecord
    private let credential: MacCredential
    private let onUpdate: (Update) -> Void
    private var client: LpmClient?
    private var retry: DispatchWorkItem?
    private var refresh: DispatchWorkItem?
    private var failures = 0
    private var stopped = false
    private var dialing = false

    init(record: MacRecord, credential: MacCredential, onUpdate: @escaping (Update) -> Void) {
        self.record = record
        self.credential = credential
        self.onUpdate = onUpdate
    }

    func start() {
        guard !stopped, !dialing else { return }
        dialing = true
        onUpdate(.state(.connecting))
        let port = Int(record.port)
        let hosts = record.hosts
        Task { [weak self] in
            let host = await HostProbe.firstReachable(hosts, port: port, timeout: Self.probeTimeout)
            guard let self, !self.stopped else { return }
            self.dialing = false
            guard let host else { return self.failed() }
            self.connect(host: host, port: port)
        }
    }

    func retryNow() {
        guard retry != nil else { return }
        retry?.cancel()
        retry = nil
        failures = 0
        start()
    }

    func stop() {
        stopped = true
        retry?.cancel()
        refresh?.cancel()
        teardown()
    }

    private func connect(host: String, port: Int) {
        let localId = record.localId
        let c = LpmClient(endpoint: .init(host: host, port: port),
                          credential: credential,
                          deviceName: UIDevice.current.name,
                          pinProvider: { Keychain.loadPin(for: localId) })
        c.inForeground = false
        client = c
        c.onState = { [weak self, weak c] state in
            guard let self, let c else { return }
            switch state {
            case .ready:
                self.failures = 0
                self.onUpdate(.state(.ready))
                c.requestProjects()
            case .failed: self.failed()
            case .idle, .connecting: break
            }
        }
        c.onProjects = { [weak self] projects in self?.onUpdate(.projects(projects)) }
        c.onProjectsChanged = { [weak self] in self?.refreshSoon() }
        c.onStatusChanged = { [weak self] _ in self?.refreshSoon() }
        c.connect()
    }

    /// A burst of agent updates asks for the list once.
    private func refreshSoon() {
        refresh?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.client?.requestProjects() }
        refresh = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.refreshDelay, execute: work)
    }

    /// Hang up and look for the machine again after a wait that grows, since it
    /// may have moved to another network meanwhile.
    private func failed() {
        teardown()
        guard !stopped else { return }
        onUpdate(.state(.offline))
        let delay = Self.retryDelays[min(failures, Self.retryDelays.count - 1)] * .random(in: 0.85...1.15)
        failures += 1
        let work = DispatchWorkItem { [weak self] in
            self?.retry = nil
            self?.start()
        }
        retry = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func teardown() {
        guard let c = client else { return }
        client = nil
        c.onState = nil
        c.onProjects = nil
        c.onProjectsChanged = nil
        c.onStatusChanged = nil
        c.shutdown()
    }
}
