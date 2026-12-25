import Foundation

/// The clock an automation runs by, when the Mac has said what it is: that of the
/// first computer it lists, else the Mac's own. "Here" is this phone.
struct AutomationHostClock {
    /// "build-server", as the note names it.
    let computer: String
    let zone: AutomationZone
    /// The Mac works its next run out by this same clock.
    let macsOwn: Bool
    var here: TimeZone = .current

    init?(machines ids: [String], known: [AutomationMachine], here: TimeZone = .current) {
        let mac = known.first { $0.here }
        let id = AutomationMachines.listed(ids).first ?? mac?.id
        guard let runner = known.first(where: { $0.id == id }), let zone = runner.timeZone else { return nil }
        computer = runner.here ? "this Mac" : runner.name.isEmpty ? "another Mac" : runner.name
        self.zone = zone
        macsOwn = runner.here || mac?.timeZone?.zone.identifier == zone.zone.identifier
        self.here = here
    }

    init?(_ job: AutomationJob, known: [AutomationMachine], here: TimeZone = .current) {
        self.init(machines: job.machines.map(\.id), known: known, here: here)
    }

    /// Whether the two clocks read differently at a moment.
    func differs(at seconds: Int) -> Bool { zone.zone.ahead(at: seconds) != here.ahead(at: seconds) }

    /// "Times are build-server's (UTC). 09:00 there is 13:00 here." Nil for a schedule
    /// that names no times and while the clocks agree on every run ahead: two places can
    /// share a clock for only part of the year.
    func note(_ times: AutomationTimes, now: Date = Date(), locale: Locale = .current) -> String? {
        guard zone.zone.identifier != here.identifier else { return nil }
        let now = Int(now.timeIntervalSince1970)
        guard let first = times.firstSlot(after: now, in: zone.zone),
              let slot = differs(at: first.at)
                ? first : times.firstSlot(after: now, in: zone.zone, where: { differs(at: $0.at) }) else { return nil }
        let from = slot == first ? "" : "From \(date(slot.at, now: now, locale: locale)), "
        let days = here.dayNumber(at: slot.at) - zone.zone.dayNumber(at: slot.at)
        let day = days == 0 ? "" : days < 0 ? ", the day before" : ", the next day"
        return "Times are \(computer)'s (\(zone.label)). \(from)\(automationClock24(slot.at, in: zone.zone)) there is "
            + "\(automationClock24(slot.at, in: here)) here\(day)."
    }

    /// "Sun, Nov 1", with the year once it isn't this one.
    private func date(_ seconds: Int, now: Int, locale: Locale) -> String {
        var style = Date.FormatStyle(locale: locale, timeZone: zone.zone).weekday(.abbreviated).month(.abbreviated).day()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone.zone
        let when = Date(timeIntervalSince1970: TimeInterval(seconds))
        if !calendar.isDate(when, equalTo: Date(timeIntervalSince1970: TimeInterval(now)), toGranularity: .year) {
            style = style.year()
        }
        return when.formatted(style)
    }
}

/// "09:00" by a zone's clock, as schedules write their times.
func automationClock24(_ seconds: Int, in zone: TimeZone) -> String {
    let minutes = (seconds + zone.ahead(at: seconds)) / 60 % (24 * 60)
    return String(format: "%02d:%02d", minutes / 60, minutes % 60)
}
