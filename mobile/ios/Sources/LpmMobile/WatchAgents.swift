import Foundation

/// What this iPhone knows of every Mac's agents, for the Watch: who waits on you and who
/// is at work, each with when that was last known true. The Mac on screen is live. Any
/// other is read from the newest of what it last said: the rows the Agents widget keeps
/// (the list as the app left it, then each alert and withdrawal since), or the Mac's last
/// push to its Live Activity, which names its agents whole.
struct WatchAgents {
    struct Agent: Equatable {
        let macId: String
        let row: AgentWidgetRow
        /// Millis.
        let asOf: Int
    }

    private struct Reading {
        let macId: String
        var live = false
        /// When the list as a whole was true, in millis.
        let asOf: Int
        var agents: [Agent]
        /// Waiting or at work too, counted by a Live Activity push but not named.
        var moreWaiting = 0
        var moreWorking = 0
    }

    /// A wait no one has withdrawn. The Mac's word that it's over reaches a phone within
    /// six hours or never (PROTOCOL.md, Withdrawing notifications).
    static let waitKeptFor = 6 * 60 * 60 * 1000
    /// The live Mac takes a moment to say an answered agent went on.
    private static let answeredFor = 10_000

    private let readings: [Reading]
    private let now: Int

    /// `answered` is when the Watch's last answers went, by `Self.identity`.
    init(macs: [AgentWidgetMac], live: AgentWidgetMac? = nil, pushed: [String: LiveSnapshot] = [:],
         answered: [String: Int] = [:], now: Int) {
        self.now = now
        var readings = macs.filter { $0.id != live?.id }.map { Self.reading($0, pushed: pushed[$0.id]) }
        let known = Set(macs.map(\.id) + [live?.id].compactMap { $0 })
        readings += pushed.filter { !known.contains($0.key) }
            .map { Self.reading(AgentWidgetMac(id: $0.key, rows: []), pushed: $0.value) }
        if let live {
            let agents = live.rows.map { row -> Agent in
                var row = row
                if row.state == .needsYou, let at = answered[Self.identity(live.id, row.project, row.key)],
                   at >= row.since ?? 0, now - at < Self.answeredFor {
                    row.state = .working
                    row.since = at
                }
                return Agent(macId: live.id, row: row, asOf: now)
            }
            readings.append(Reading(macId: live.id, live: true, asOf: now, agents: agents))
        }
        self.readings = readings
    }

    static func identity(_ macId: String, _ project: String, _ key: String) -> String {
        [macId, project, key].joined(separator: "\u{0}")
    }

    /// The agents waiting on you, the newest wait first.
    var waiting: [Agent] {
        readings.flatMap(\.agents)
            .filter { $0.row.state == .needsYou && now - $0.asOf < Self.waitKeptFor }
            .sorted { ($0.row.since ?? 0) > ($1.row.since ?? 0) }
    }

    /// The agents at work, the longest at it first; nil with none.
    var working: WatchWorking? {
        let agents = readings.flatMap(\.agents).filter { $0.row.state == .working }
            .sorted { ($0.row.since ?? .max, $0.row.project, $0.row.key) < ($1.row.since ?? .max, $1.row.project, $1.row.key) }
            .map { agent in
                WatchWorker(id: Self.identity(agent.macId, agent.row.project, agent.row.key),
                            project: agent.project, agent: agent.row.title,
                            since: agent.row.since.map(Date.init(millis:)), asOf: Date(millis: agent.asOf))
            }
        let uncounted = readings.filter { $0.moreWorking > 0 && now - $0.asOf < Int(WatchWorking.keptFor * 1000) }
        let more = uncounted.map(\.asOf).min().map {
            WatchWorking.More(count: uncounted.map(\.moreWorking).reduce(0, +), asOf: Date(millis: $0))
        }
        return WatchWorking(agents: agents, more: more).at(Date(millis: now))
    }

    /// Whether the Mac has said since `at` that this agent is past what a notification
    /// announced: its wait was answered, or it took up work again after a finish.
    func movedOn(macId: String?, project: String, key: String, blocks: Bool, at: Int) -> Bool {
        let from = { (reading: Reading) in
            (macId ?? "").isEmpty ? reading.live : reading.macId == macId
        }
        guard let reading = readings.first(where: from), reading.live || reading.asOf > at else { return false }
        guard let agent = reading.agents.first(where: { $0.row.project == project && $0.row.key == key }) else {
            return blocks && reading.moreWaiting == 0
        }
        return blocks ? agent.row.state != .needsYou : agent.row.state == .working || agent.row.state == .needsYou
    }

    private static func reading(_ mac: AgentWidgetMac, pushed: LiveSnapshot?) -> Reading {
        let listed = mac.listedAt ?? 0
        guard let pushed, let sent = pushed.ts, sent > listed else {
            let agents = mac.rows.map { Agent(macId: mac.id, row: $0, asOf: max(listed, $0.changedAt)) }
            return Reading(macId: mac.id, asOf: listed, agents: agents)
        }
        let same = { (a: AgentWidgetRow, b: AgentWidgetRow) in a.identity == b.identity }
        var rows = pushed.agents.map { named -> AgentWidgetRow in
            var row = AgentWidgetRow(named)
            if row.state == .needsYou, let kept = mac.rows.first(where: { same($0, row) })?.ask, kept.ts >= named.since {
                row.ask = kept
            }
            return row
        }
        let moreWaiting = max(0, pushed.waiting - rows.filter { $0.state == .needsYou }.count)
        let moreWorking = max(0, pushed.working - rows.filter { $0.state == .working }.count)
        // An alert, an answer from this phone or a withdrawal that came after that push.
        let later = mac.rows.filter { $0.changedAt > sent }
        rows.removeAll { row in
            (mac.cleared?[row.identity] ?? 0) > sent || later.contains { same($0, row) }
        }
        var agents = (rows + later).map { Agent(macId: mac.id, row: $0, asOf: max(sent, $0.changedAt)) }
        // The waits it counts without naming are the ones the phone already had.
        agents += mac.rows
            .filter { row in row.state == .needsYou && !agents.contains { same($0.row, row) } }
            .prefix(moreWaiting)
            .map { Agent(macId: mac.id, row: $0, asOf: max(listed, $0.changedAt)) }
        return Reading(macId: mac.id, asOf: sent, agents: agents, moreWaiting: moreWaiting, moreWorking: moreWorking)
    }
}

extension WatchAgents.Agent {
    /// The project, as the Mac's sidebar names it.
    var project: String { row.projectLabel ?? row.project }
}

extension Date {
    init(millis: Int) {
        self.init(timeIntervalSince1970: Double(millis) / 1000)
    }
}

private extension AgentWidgetRow {
    var changedAt: Int { until ?? since ?? 0 }

    init(_ agent: LiveSnapshot.Agent) {
        let state = agent.agentState
        let began = state == .working && agent.turnStart > 0 ? agent.turnStart : agent.since
        self.init(project: agent.project, key: agent.key, terminalId: agent.terminalId.isEmpty ? nil : agent.terminalId,
                  title: agent.tabName, state: state, since: began > 0 ? began : nil,
                  until: agent.endedAt > 0 ? agent.endedAt : nil,
                  ask: agent.ask.map { AgentWidgetAsk($0, ts: agent.since) },
                  projectLabel: agent.projectLabel.isEmpty ? nil : agent.projectLabel)
    }
}
