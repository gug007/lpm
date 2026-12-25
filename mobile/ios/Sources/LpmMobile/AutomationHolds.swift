import Foundation

/// The copy an automation's last run left in a project: nothing runs there again
/// until it's removed (PROTOCOL.md, JobCopyHold).
struct AutomationCopyHold: Equatable {
    let project: String
    let copy: String
    let copyName: String
    /// When the run that made it ended.
    let since: Int?

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        copy = o["copy"] as? String ?? ""
        copyName = o["copyName"] as? String ?? ""
        since = o["since"] as? Int
    }
}

/// A run turned away because the last one's copy was still there.
let automationSkippedForCopy = "skipped-pending-copy"

extension AutomationJob {
    /// What holds its next run up in `project`; nil while it runs there.
    func copyHold(in project: String) -> AutomationCopyHold? {
        guard valid, enabled, !runHere(project).running else { return nil }
        return holds?.first { $0.project == project }
    }

    /// The folders a run now starts in: everywhere no copy holds it up.
    var openTargets: [String] {
        let held = Set((holds ?? []).map(\.project))
        return runTargets.filter { !held.contains($0) }
    }

    /// Its last result only says a run was turned away, and `holds` says whether
    /// one still would be.
    var lastRunWasTurnedAway: Bool { holds != nil && lastResult == automationSkippedForCopy }
}

/// "On hold since yesterday", "since 10:32", "since Monday", "since Dec 3".
func automationHoldSince(_ since: Int?, now: Date = Date(), calendar: Calendar = .current,
                         locale: Locale = .current) -> String {
    guard let since else { return "On hold" }
    let date = Date(timeIntervalSince1970: TimeInterval(since))
    let ago = calendar.dateComponents([.day], from: calendar.startOfDay(for: date),
                                      to: calendar.startOfDay(for: now)).day ?? 0
    let when = switch ago {
    case ...0: date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: locale))
    case 1: "yesterday"
    case ..<7: date.formatted(.dateTime.weekday(.wide).locale(locale))
    default: date.formatted(.dateTime.month(.abbreviated).day().locale(locale))
    }
    return "On hold since \(when)"
}

/// What lets a held automation run again; `removing` once its copy is on its way out.
func automationHoldText(_ copy: String, removing: Bool) -> String {
    removing ? "It runs again once \(copy), the last run's copy, is gone."
        : "It runs again once you remove \(copy), the last run's copy."
}
