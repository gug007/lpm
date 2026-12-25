import SwiftUI

/// Under an automation's times, whose clock they are once that isn't this phone's:
/// "Times are build-server's (UTC). 09:00 there is 13:00 here."
struct AutomationClockNote: View {
    let clock: AutomationHostClock?
    let times: AutomationTimes

    init(job: AutomationJob, known: [AutomationMachine]) {
        clock = AutomationHostClock(job, known: known)
        times = AutomationTimes(job)
    }

    /// What the form says so far. A schedule it only shows is the job's own.
    init(draft: JobEditorDraft, job: AutomationJob?, known: [AutomationMachine]) {
        clock = AutomationHostClock(machines: draft.machines, known: known)
        times = AutomationTimes(draft, job: job)
    }

    var body: some View {
        if let note = clock?.note(times) {
            Text(note)
                .font(.footnote)
                // Not .secondary, which a section's footer would dim twice.
                .foregroundStyle(Color(.secondaryLabel))
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

extension AutomationTimes {
    init(_ draft: JobEditorDraft, job: AutomationJob?) {
        if draft.keptSchedule != nil, let job {
            self.init(job)
            return
        }
        func minutes(_ time: String) -> Int? {
            let parts = time.split(separator: ":").compactMap { Int($0) }
            return parts.count == 2 ? parts[0] * 60 + parts[1] : nil
        }
        self.init(atMinutes: minutes(draft.time) ?? 0,
                  untilMinutes: draft.randomWindow ? minutes(draft.untilTime) : nil,
                  days: draft.days)
        if draft.keptSchedule != nil || draft.scheduleMode != "time" { mode = .none }
    }
}
