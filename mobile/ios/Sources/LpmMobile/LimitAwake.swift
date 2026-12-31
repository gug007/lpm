import Foundation

/// What a limit bar says about the Mac being awake when something continues at the reset:
/// it goes out only from there, awake with lpm open. The desktop's stayAwake.ts.
enum LimitAwake {
    enum Need: Equatable {
        /// Keep awake can see it through.
        case hold
        /// It can't.
        case say
        /// Keep awake is on for it, but power stops it.
        case stopped
    }

    /// Keep awake as it was, and until when the bar's button had it stay on.
    struct Before: Equatable {
        let mode: MacKeepAwake.Mode
        let endsAt: Date?
        var agentsAfter = false
        let until: Date
    }

    /// A time this close needs no word: the Mac is in use.
    private static let soon: TimeInterval = 30 * 60
    /// How late it may still go out, so how long past its time the Mac stays awake.
    private static let late: TimeInterval = 5 * 60

    /// Nil when nothing needs saying about `at`.
    static func need(_ state: MacKeepAwake, endsAt: Date?, at: Date, now: Date) -> Need? {
        if at.timeIntervalSince(now) < soon { return nil }
        let lasts = state.mode == .always || (state.mode == .timed && endsAt.map { $0 >= at } == true)
        if lasts { return state.paused ? .stopped : nil }
        return state.supported && minutes(until: at, now: now) <= MacKeepAwake.maxMinutes ? .hold : .say
    }

    static func minutes(until at: Date, now: Date) -> Int {
        Int((at.addingTimeInterval(late).timeIntervalSince(now) / 60).rounded(.up))
    }

    static func needWords(_ macName: String) -> String { "Needs \(macName) awake, with lpm open" }

    static func heldWords(_ macName: String) -> String {
        "\(macName.prefix(1).uppercased())\(macName.dropFirst()) stays awake until then. Keep lpm open. "
            + "Closing a laptop's lid still puts it to sleep."
    }
}
