import Foundation

/// When an automation runs next, on the clock it runs by and on this phone's. The
/// Mac works the time out by its own clock, which is the wrong moment for one that
/// runs on a computer with another; that one is worked out here.
struct AutomationNextRun: Equatable {
    let slot: AutomationSlot
    /// The runner's zone, once its clock and this phone's read differently then.
    let zone: TimeZone?
    let here: TimeZone
    /// The run before it, left out just this once.
    let skips: Int?
    var locale = Locale.current

    /// Nil when nothing is coming, or when it can't be told: this phone doesn't hear of
    /// another computer's runs, so not whether the one in a window open now has been.
    init?(_ job: AutomationJob, known: [AutomationMachine], here: TimeZone = .current, now: Date = Date()) {
        guard job.valid, job.enabled, let next = job.nextFireAt else { return nil }
        let clock = AutomationHostClock(job, known: known, here: here)
        let times = AutomationTimes(job)
        let now = Int(now.timeIntervalSince1970)
        let left = job.skips.flatMap { $0 > now ? $0 : nil }
        if let clock, !clock.macsOwn, times.readsClock {
            guard !times.needsRunner, let first = times.firstSlot(after: now, in: clock.zone.zone),
                  first.at > now else { return nil }
            skips = left == nil ? nil : first.at
            guard let slot = left == nil
                ? first : times.firstSlot(after: first.untilAt ?? first.at, in: clock.zone.zone) else { return nil }
            self.slot = slot
        } else {
            slot = AutomationSlot(at: next)
            skips = left
        }
        let at = slot.at
        zone = times.readsClock ? clock.flatMap { $0.differs(at: at) ? $0.zone.zone : nil } : nil
        self.here = here
    }

    /// "in 9 hours", for the page's pill.
    func relative(now: Date = Date()) -> String {
        automationNextRunText(slot.at, now: now)
    }

    /// "13:00 here, in 9 hours", after a schedule that names the runner's own time. The
    /// time comes first: a long row loses its end.
    func inList(now: Date = Date()) -> String {
        guard let zone else { return relative(now: now) }
        return "\(hereDay(zone))\(hours { automationClock24($0, in: here) }) here, \(relative(now: now))"
    }

    /// "Fri at 9:00 AM (1:00 PM here)", or the plain "Today at 9:00 AM" on one clock.
    func onClock(now: Date = Date()) -> String {
        guard let zone else {
            guard let until = slot.untilAt else { return automationClockText(slot.at) }
            return "\(day(slot.at, in: here, now: now)) between \(time(slot.at, in: here)) and \(time(until, in: here))"
        }
        let there = slot.untilAt.map { "between \(time(slot.at, in: zone)) and \(time($0, in: zone))" }
            ?? "at \(time(slot.at, in: zone))"
        return "\(day(slot.at, in: zone, now: now)) \(there) (\(hereDay(zone))\(hours { time($0, in: here) }) here)"
    }

    private func hours(_ text: (Int) -> String) -> String {
        [slot.at, slot.untilAt].compactMap { $0 }.map(text).joined(separator: "–")
    }

    /// "Sat " when the run falls on another day here.
    private func hereDay(_ zone: TimeZone) -> String {
        guard here.dayNumber(at: slot.at) != zone.dayNumber(at: slot.at) else { return "" }
        return Date(timeIntervalSince1970: TimeInterval(slot.at))
            .formatted(Date.FormatStyle(locale: locale, timeZone: here).weekday(.abbreviated)) + " "
    }

    /// The day is named, not called today: today there can be tomorrow here.
    private func day(_ seconds: Int, in zone: TimeZone, now: Date) -> String {
        let style = Date.FormatStyle(locale: locale, timeZone: zone)
        let near = zone.dayNumber(at: seconds) - zone.dayNumber(at: Int(now.timeIntervalSince1970)) < 7
        return Date(timeIntervalSince1970: TimeInterval(seconds))
            .formatted(near ? style.weekday(.abbreviated) : style.month(.abbreviated).day())
    }

    private func time(_ seconds: Int, in zone: TimeZone) -> String {
        Date(timeIntervalSince1970: TimeInterval(seconds))
            .formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: locale, timeZone: zone))
    }
}
