import Foundation

/// One run of an automation left out while it stays on, in the desktop's words.
extension AutomationNextRun {
    /// "Tomorrow 02:00", under the menu's choice: the run it leaves out or puts back.
    func skipTime(now: Date = Date()) -> String {
        let when = skipMoment(skips ?? slot.at, now: now)
        return when.prefix(1).uppercased() + when.dropFirst()
    }

    /// "Skips tomorrow 02:00", or nil when the next run isn't left out.
    func skipsText(now: Date = Date()) -> String? {
        skips.map { "Skips \(skipMoment($0, now: now))" }
    }

    private func skipMoment(_ at: Int, now: Date) -> String {
        if at <= Int(now.timeIntervalSince1970) { return "in a moment" }
        let day = automationDayWord(Date(timeIntervalSince1970: TimeInterval(at)), now: now)
        return "\(day) \(automationClock24(at, in: here))"
    }
}

extension AppModel {
    /// The run Skip next run or Don't skip is about: nil where no run comes by itself,
    /// and on a Mac that can't leave one out.
    func automationSkip(_ job: AutomationJob, project: String? = nil) -> AutomationNextRun? {
        guard client?.hostFeatures.contains(LpmClient.skipJobRunFeature) == true,
              job.hasOnOffSwitch, job.scheduleMode != "event",
              !automationOnHold(job, project: project), !job.isPaused(in: project),
              job.runTargets.contains(where: { !job.archivedTargets.contains($0) }) else { return nil }
        return AutomationNextRun(job, known: automationMachines)
    }

    func skipAutomationRun(_ job: AutomationJob, skip: Bool) {
        let targets = job.runTargets.filter { !job.archivedTargets.contains($0) }
        forEachAutomationTarget(job, in: targets) {
            $0.skipJobRun(project: $1, jobId: job.id, skip: skip, seen: skip ? job.nextFireAt : nil)
        }
    }
}
