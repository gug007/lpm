import SwiftUI
import UIKit

extension AppModel {
    /// A finished agent stays on the Live Activity this long, as on the Mac's.
    private static let liveRecentMillis = 30 * 60 * 1000
    private static let liveMaxAgents = 4

    /// The live Mac's agents as its Live Activity shows them, ordered as the Mac
    /// orders its updates: who waits on you, the longest wait first, then who
    /// works and who finished lately, newest first. Nil
    /// while what's on screen isn't a Mac's live list, and when nothing would keep
    /// the activity current once the app has left the screen: Demo Mode, or a Mac
    /// that predates Live Activities.
    var liveActivityReading: LiveActivityReading? {
        guard liveActivitiesEnabled, !demoMode, !isVisit, let mac = agentWidgetMac,
              client?.hostFeatures.contains(LpmClient.liveActivityFeature) == true,
              let record = activeRecord, record.via == nil else { return nil }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let labels = Dictionary(projects.map { ($0.name, $0.label) }, uniquingKeysWith: { first, _ in first })
        let rank: (AgentState) -> Int = { $0 == .needsYou ? 0 : $0 == .working ? 1 : 2 }
        let rows = mac.rows
            .filter { row in
                switch row.state {
                case .needsYou, .working: return true
                case .done, .error: return now - (row.until ?? row.since ?? now) <= Self.liveRecentMillis
                case .idle: return false
                }
            }
            .sorted { a, b in
                if rank(a.state) != rank(b.state) { return rank(a.state) < rank(b.state) }
                return a.state == .needsYou ? (a.since ?? 0) < (b.since ?? 0) : (a.since ?? 0) > (b.since ?? 0)
            }
        let agents = rows.prefix(Self.liveMaxAgents).map { row in
            LiveSnapshot.Agent(project: row.project, projectLabel: labels[row.project] ?? "",
                               terminal: row.title, terminalId: row.terminalId ?? "", key: row.key,
                               agent: "", state: row.state.macStatus, since: row.since ?? 0,
                               turnStart: row.since ?? 0, endedAt: row.until ?? 0)
        }
        let waiting = rows.filter { $0.state == .needsYou }.count
        let working = rows.filter { $0.state == .working }.count
        let snapshot = LiveSnapshot(live: waiting + working > 0, waiting: waiting, working: working,
                                    agents: Array(agents))
        return LiveActivityReading(serverId: mac.id, macName: record.displayName, snapshot: snapshot,
                                   refreshes: client?.hostFeatures.contains(LpmClient.liveActivityRefreshFeature) == true)
    }

    /// The push-to-start token a Mac may start this phone's Live Activity with,
    /// while Lock Screen agents are on.
    var liveStartToken: String? {
        liveActivitiesEnabled ? liveActivities.startToken : nil
    }

    /// Hand the live Mac its Live Activity's token and the push-to-start token, on
    /// every new token and every reconnect; a Mac that predates Live Activities
    /// never hears of them, and one that can't start them hears only of the first.
    func sendLiveActivityTokenIfPossible() {
        guard case .ready = connection, let client, !demoMode, !isVisit,
              let record = activeRecord, record.via == nil else { return }
        client.reportLiveActivity(on: liveActivitiesEnabled, token: liveActivities.tokens[agentWidgetId(record)],
                                  startToken: liveStartToken, env: Self.apnsEnvironment)
    }

    /// The toggle went off: the live Mac stops sending updates and starting Live
    /// Activities. The sweep tells the other Macs.
    func stopLiveActivityUpdates() {
        guard case .ready = connection, let client,
              client.hostFeatures.contains(LpmClient.liveActivityFeature) else { return }
        client.sendLiveActivity(on: false, token: nil, env: Self.apnsEnvironment)
    }

    func wireLiveActivities() {
        liveActivities.onToken = { [weak self] serverId, token in
            self?.liveActivityChanged(serverId: serverId, token: token)
        }
        liveActivities.onStartToken = { [weak self] in
            guard let self, !self.demoMode else { return }
            self.sendLiveActivityTokenIfPossible()
            self.syncPushRegistration()
        }
        liveActivities.onDismissed = { [weak self] serverId in
            self?.liveActivityChanged(serverId: serverId, token: nil)
        }
    }

    /// A Live Activity's token, or nil once it was swiped away, for its Mac: over
    /// the connection when that's the live Mac, else on an errand. A Mac that
    /// starts them drops a swiped one's token and holds the next one back until
    /// its agents are done; an older one just stops, until the app starts the next.
    private func liveActivityChanged(serverId: String, token: String?) {
        guard liveActivitiesEnabled, !demoMode else { return }
        if isLiveMac(serverId), let client {
            client.reportLiveActivity(token: token, startToken: liveStartToken, dismissed: token == nil,
                                      env: Self.apnsEnvironment)
        } else {
            Task { await tellLiveActivity(serverId: serverId, token: token) }
        }
    }

    /// The Mac on screen, with its connection up and no other Mac in between.
    private func isLiveMac(_ serverId: String) -> Bool {
        guard case .ready = connection, !isVisit, let record = activeRecord, record.via == nil else { return false }
        return agentWidgetId(record) == serverId
    }

    /// Tell a Mac the app isn't talking to about its Live Activity: the token of
    /// one it started while the app was closed, or nil when that was swiped away.
    /// The app may have been woken just for this, so it asks for the time it takes.
    private func tellLiveActivity(serverId: String, token: String?) async {
        guard let mac = MacErrand.mac(serverId: serverId) else { return }
        let hold = BackgroundHold("lpm.liveActivity")
        hold.on = true
        defer { hold.on = false }
        let start = liveStartToken
        _ = await MacErrand.run(to: mac, deviceName: UIDevice.current.name,
                                timeout: Self.liveErrandTimeout) { client, done in
            client.onLiveActivity = done
            let sent = client.reportLiveActivity(token: token, startToken: start, dismissed: token == nil,
                                                 env: Self.apnsEnvironment)
            if !sent { done(false) }
        }
    }

    private static let liveErrandTimeout: TimeInterval = 20

    static var apnsEnvironment: String {
        #if DEBUG
        "sandbox"
        #else
        "production"
        #endif
    }
}

/// What the Live Activity of the Mac on screen should show.
struct LiveActivityReading: Equatable {
    let serverId: String
    let macName: String
    let snapshot: LiveSnapshot
    /// The Mac sends its updates again every few minutes, so one gone quiet is out of date.
    let refreshes: Bool
}

private extension AgentState {
    /// The status string the Mac's updates carry for the state.
    var macStatus: String {
        switch self {
        case .needsYou: return "Waiting"
        case .working: return "Running"
        case .done: return "Done"
        case .error: return "Error"
        case .idle: return ""
        }
    }
}

/// Keeps the Live Activity in step with the live Mac, once its agents have
/// settled for a second so a burst of status changes is one update.
struct LiveActivityPublisher: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        let reading = model.liveActivityReading
        Color.clear
            .task(id: reading) {
                guard let reading else { return }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                guard !Task.isCancelled else { return }
                await show(reading)
            }
            .onChange(of: scenePhase) { old, _ in
                guard old == .active, let reading else { return }
                Task { await show(reading, leaving: true) }
            }
    }

    private func show(_ reading: LiveActivityReading, leaving: Bool = false) async {
        await model.liveActivities.show(reading.snapshot, serverId: reading.serverId, macName: reading.macName,
                                        refreshes: reading.refreshes, leaving: leaving)
    }
}
