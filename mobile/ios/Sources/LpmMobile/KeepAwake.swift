import Foundation

/// Keep awake on the Mac (`keepAwake` in PROTOCOL.md): kept awake while agents
/// work and for a while after, for a set time, or until turned off. The same
/// words as the Mac's own menu.
struct MacKeepAwake: Equatable {
    enum Mode: String, CaseIterable {
        case off, agents, timed, always
    }

    enum Power: String {
        case unsupported, idle, failed, awake, battery, low
    }

    var supported: Bool
    var mode: Mode
    var active: Bool
    /// The agents that hold it: those at work, and those waiting for an answer while
    /// they count.
    var agents: Int
    /// Agents waiting for an answer, whether they hold it or not.
    var waiting: Int
    /// Nil from an older Mac, which always counts them.
    var countWaiting: Bool?
    /// The set time goes back to following agents when it ends.
    var agentsAfter: Bool
    /// Somebody is in a tab it shares, which holds it whatever the mode.
    var sharing: Bool
    /// What the switch under Mobile devices holds it for: "phones" or "computers".
    var reach: String?
    /// It goes to sleep once its agents finish, this one time.
    var sleepAfter: Bool
    /// Milliseconds until the set time or the after-agents countdown ends, as of
    /// when the frame arrived.
    var endsIn: Int?
    var tailMinutes: Int
    var floor: Int
    var power: Power

    init?(_ o: [String: Any]) {
        guard let mode = Mode(rawValue: o["mode"] as? String ?? "") else { return nil }
        self.mode = mode
        supported = o["supported"] as? Bool ?? true
        active = o["active"] as? Bool ?? false
        agents = o["agents"] as? Int ?? 0
        waiting = o["waiting"] as? Int ?? 0
        countWaiting = o["countWaiting"] as? Bool
        agentsAfter = o["agentsAfter"] as? Bool ?? false
        sharing = o["sharing"] as? Bool ?? false
        reach = o["reach"] as? String
        sleepAfter = o["sleepAfter"] as? Bool ?? false
        endsIn = o["endsIn"] as? Int
        tailMinutes = o["tailMinutes"] as? Int ?? 5
        floor = o["floor"] as? Int ?? 20
        power = Power(rawValue: o["power"] as? String ?? "") ?? .idle
    }

    static let presets = [30, 60, 120, 240, 480]
    /// What the menu adds to a set time that is running.
    static let extensions = [30, 60, 120]
    /// The longest set time the Mac takes: 99 hours 59 minutes.
    static let maxMinutes = 5999

    /// On, but the Mac isn't held: on battery, at the battery limit, or the
    /// system refused.
    var paused: Bool { mode != .off && [.battery, .low, .failed].contains(power) }

    /// Holding now.
    var isOn: Bool { mode != .off && active && !paused }

    /// The short text beside the Mac's name: "2 agents", "1h 42m", "On", "Paused".
    func badge(left: TimeInterval?) -> String? {
        if paused { return "Paused" }
        switch mode {
        case .off: return nil
        case .agents:
            if agents > 0 { return agents == 1 ? "1 agent" : "\(agents) agents" }
            return left.map(Self.shortLeft) ?? "Agents"
        case .timed: return Self.shortLeft(left ?? 0)
        case .always: return "On"
        }
    }

    /// What holds and until when.
    func line(left: TimeInterval?, now: Date) -> String {
        switch mode {
        case .off:
            return heldFor.map { "Only \($0) keeps it awake." } ?? "Sleeps on its usual schedule."
        case .agents:
            if agents > 0 { return "\(holdingText). \(afterLast)" }
            let waits = waiting > 0 ? "\(Self.waits(waiting))." : nil
            if let left {
                let ends = "\(sleepAfter ? "Goes to sleep" : "Can sleep") in \(Self.clock(left))"
                return waits.map { "\($0) \(ends) unless you answer." }
                    ?? "Agents finished. \(ends) unless another one starts."
            }
            return waits.map { "\($0) Stays awake once \(waiting == 1 ? "it" : "one") works again." }
                ?? "No agent is working. Stays awake when the next one starts."
        case .timed:
            let left = left ?? 0
            let until = now.addingTimeInterval(left).formatted(date: .omitted, time: .shortened)
            let after = agentsAfter ? ", then while agents work" : ""
            return "Awake until \(until) · \(Self.span(Int((left / 60).rounded(.up)))) left\(after)."
        case .always:
            return "Awake until you turn it off."
        }
    }

    /// The agents that hold it, told apart: at work, and waiting for an answer.
    private var holding: (working: Int, waiting: Int) {
        let waiting = countWaiting == true ? min(waiting, agents) : 0
        return (agents - waiting, waiting)
    }

    /// "2 agents working", "1 agent waits for you", "2 agents working, 1 waiting for you".
    private var holdingText: String {
        let (working, waiting) = holding
        if working == 0 { return Self.waits(waiting) }
        return "\(Self.agents(working)) working" + (waiting > 0 ? ", \(waiting) waiting for you" : "")
    }

    private var afterLast: String {
        if tailMinutes > 0 {
            return "Stays awake \(Self.span(tailMinutes)) after the last one finishes\(sleepAfter ? ", then goes to sleep" : "")."
        }
        return "\(sleepAfter ? "Goes to" : "Can") sleep as soon as the last one finishes."
    }

    /// What holds it though no mode does: a shared tab, or the switch under Mobile
    /// devices in its Settings.
    var heldFor: String? {
        if active { return nil }
        if sharing && power == .awake { return "a shared tab" }
        switch reach {
        case "phones": return "remote control"
        case "computers": return "Allow control"
        default: return nil
        }
    }

    /// What a set time picked now goes back to: following agents, or nothing.
    var goesBackToAgents: Bool {
        countWaiting != nil && (mode == .agents || (mode == .timed && agentsAfter))
    }

    /// The end of the sentence about a set time.
    var afterSetTime: String {
        goesBackToAgents ? "then while agents work" : "then sleeps on its usual schedule"
    }

    private static func agents(_ n: Int) -> String { n == 1 ? "1 agent" : "\(n) agents" }
    private static func waits(_ n: Int) -> String { "\(agents(n)) \(n == 1 ? "waits" : "wait") for you" }

    /// Why a mode that is on isn't holding, and what that leaves at risk; nil
    /// while it holds.
    func pausedNote(macName: String) -> String? {
        guard paused else { return nil }
        if power == .failed { return "Couldn't keep \(macName) awake. Turn it off and on to try again." }
        let why = power == .low ? "Battery at \(floor)% or less" : "On battery"
        let atWork = holding.working
        let working = atWork == 0 ? "" : " while \(atWork == 1 ? "1 agent is" : "\(atWork) agents are") working"
        return "\(why), so \(macName) can sleep\(working)."
    }

    /// The way out while it's paused on battery: a setting only the Mac changes.
    func batteryHint(noun: String) -> String? {
        paused && power == .battery ? "Turn on “On battery too” on the \(noun) to keep it awake." : nil
    }

    /// "4:32" or "1:29:58", rounded up so it reads 0:01 until the very end.
    static func clock(_ seconds: TimeInterval, rounding: FloatingPointRoundingRule = .up) -> String {
        let total = max(0, Int(seconds.rounded(rounding)))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
    }

    /// "1h 42m", "42m", then "4:32" in the last ten minutes, as the Mac's
    /// sidebar says it.
    static func shortLeft(_ seconds: TimeInterval) -> String {
        if seconds <= 600 { return clock(seconds) }
        let minutes = Int((seconds / 60).rounded(.up))
        let h = minutes / 60, m = minutes % 60
        if h == 0 { return "\(m)m" }
        return m == 0 ? "\(h)h" : "\(h)h \(m)m"
    }

    /// "45 min", "2 h", "1 h 30 min".
    static func span(_ minutes: Int) -> String {
        let h = minutes / 60, m = minutes % 60
        if h == 0 { return "\(m) min" }
        return m == 0 ? "\(h) h" : "\(h) h \(m) min"
    }

    /// A preset's menu title: "For 30 Minutes", "For 2 Hours".
    static func presetTitle(_ minutes: Int) -> String {
        if minutes < 60 { return "For \(minutes) Minutes" }
        let h = minutes / 60
        return h == 1 ? "For 1 Hour" : "For \(h) Hours"
    }

    /// An extension's menu title: "Add 30 Minutes", "Add 1 Hour", "Add 2 Hours".
    static func extendTitle(_ minutes: Int) -> String {
        if minutes < 60 { return "Add \(minutes) Minutes" }
        let h = minutes / 60
        return h == 1 ? "Add 1 Hour" : "Add \(h) Hours"
    }

    /// When the clock next shows `hour`:`minute`: today if that's still ahead,
    /// otherwise tomorrow.
    static func nextTime(hour: Int, minute: Int, after now: Date, calendar: Calendar = .current) -> Date {
        calendar.nextDate(after: now, matching: DateComponents(hour: hour, minute: minute, second: 0),
                          matchingPolicy: .nextTime) ?? now.addingTimeInterval(60)
    }

    /// The minutes a set time needs to last until `end`, rounded up and kept
    /// within what the Mac takes.
    static func minutes(until end: Date, from now: Date) -> Int {
        let minutes = Int((end.timeIntervalSince(now) / 60).rounded(.up))
        return min(max(minutes, 1), maxMinutes)
    }
}
