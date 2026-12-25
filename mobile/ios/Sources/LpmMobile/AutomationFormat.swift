import SwiftUI

// MARK: - Threads

/// A run plus the follow-up replies that grew out of it: one row in the run
/// history, one page in the conversation view.
struct AutomationThread: Identifiable {
    let root: AutomationHistoryEntry
    var replies: [AutomationHistoryEntry]

    var id: Int { root.at }
    var entries: [AutomationHistoryEntry] { [root] + replies }
    var tail: AutomationHistoryEntry { replies.last ?? root }
    /// A question in the run still waits for an answer.
    var waiting: Bool { entries.contains(where: \.waiting) }
}

func automationThreads(_ entries: [AutomationHistoryEntry]) -> [AutomationThread] {
    var threads: [AutomationThread] = []
    var bySession: [String: Int] = [:]
    var byAt: [Int: Int] = [:]

    for entry in entries {
        let resumedIndex = entry.resumed.isEmpty ? nil : bySession[entry.resumed]
        let followsIndex = entry.follows.flatMap { byAt[$0] }
        let index: Int
        if let parent = resumedIndex ?? followsIndex {
            threads[parent].replies.append(entry)
            index = parent
        } else {
            threads.append(AutomationThread(root: entry, replies: []))
            index = threads.count - 1
        }
        if !entry.session.isEmpty { bySession[entry.session] = index }
        byAt[entry.at] = index
    }
    return threads
}

/// The job a page opened for `project` is about. A shared job is one row over
/// several projects, so it answers to any of them — a page reached from a
/// notification carries the project that ran, which need not be the one the list
/// addresses it by.
func automationMatching(_ jobs: [AutomationJob],
                        _ project: String, _ jobId: String) -> AutomationJob? {
    jobs.first { $0.id == jobId && ($0.runTargets.contains(project) || $0.runProject == project) }
}

// MARK: - Scope

/// What a row says about its job's reach, when that isn't already its section:
/// no project, or the several it spans. A shared job that runs in one project
/// says nothing extra — the section it sits in already names that project.
func automationScopeTag(_ job: AutomationJob) -> String? {
    if job.standalone { return "NO PROJECT" }
    if job.runsIn.count > 1 { return "\(job.runsIn.count) PROJECTS" }
    return job.source == "repo" ? "IN REPO" : nil
}

/// Where a job runs, said in a few words for its row: the project's own name
/// when there's one, a count when there are several, and "All projects" when
/// that count is every project there is.
func automationScopeLabel(_ job: AutomationJob, projectCount: Int) -> String {
    let targets = job.runsIn
    if targets.isEmpty { return "No project" }
    if targets.count == 1 { return targets[0] }
    if targets.count >= projectCount { return "All projects" }
    return "\(targets.count) projects"
}

/// The ones waiting on the user lead, then newest activity first, with everything
/// unread ahead of everything read — the list is a feed of what the automations did,
/// not a directory of what exists.
func automationsSortedForList(_ jobs: [AutomationJob]) -> [AutomationJob] {
    jobs.sorted { a, b in
        let pressing = (automationPressing(a), automationPressing(b))
        if pressing.0 != pressing.1 { return pressing.0 < pressing.1 }
        if (a.unread > 0) != (b.unread > 0) { return a.unread > 0 }
        if a.running != b.running { return a.running }
        let lastA = a.lastRunAt ?? 0
        let lastB = b.lastRunAt ?? 0
        if lastA != lastB { return lastA > lastB }
        return a.displayName.localizedCaseInsensitiveCompare(b.displayName) == .orderedAscending
    }
}

/// A run stays unread while any message in it is — a reply that landed since is
/// the part that hasn't been read.
func automationThreadUnread(_ thread: AutomationThread) -> Bool {
    thread.root.unread || thread.replies.contains { $0.unread }
}

/// Where a job runs, for its own page: the project, the count when it spans
/// several, or the home folder when it belongs to none.
func automationScopeText(_ job: AutomationJob) -> String {
    if job.standalone { return "No project" }
    if job.runsIn.count > 1 { return "\(job.runsIn.count) projects" }
    return job.runsIn.first ?? ""
}

/// A question's first line, which is what it asks, and whatever it goes on to
/// explain, which reads as text under it.
func automationAskParts(_ text: String) -> (headline: String, details: String) {
    guard let end = text.firstIndex(of: "\n") else { return (text, "") }
    return (String(text[..<end]),
            text[end...].trimmingCharacters(in: .whitespacesAndNewlines))
}

/// Which agent answers the prompt, at what model and effort — "Claude · opus ·
/// high effort". An unpinned job says "Default", which is what the app picks.
func automationAgentText(_ job: AutomationJob) -> String {
    var parts = [automationAgentName(job.agent)]
    if !job.model.isEmpty { parts.append(job.model) }
    if !job.effort.isEmpty { parts.append("\(job.effort) effort") }
    return parts.joined(separator: " · ")
}

/// Who a run's conversation is with; the Mac's default agent isn't known here.
func automationAgentAddressed(_ agent: String) -> String {
    agent.isEmpty ? "the agent" : automationAgentName(agent)
}

private func automationAgentName(_ agent: String) -> String {
    if agent.isEmpty { return "Default" }
    return AutomationRunRules.agents.first { $0.id == agent }?.label
        ?? agent.prefix(1).uppercased() + agent.dropFirst()
}

// MARK: - Schedule prose

/// "6 hours" / "30 minutes" / "2 days" — a gap sized to the unit it reads best in.
private func intervalParts(_ secs: Int) -> (value: Int, unit: String) {
    if secs > 0, secs % 86400 == 0 { return (secs / 86400, "day") }
    if secs > 0, secs % 3600 != 0 { return (max(1, secs / 60), "minute") }
    return (max(1, secs / 3600), "hour")
}

private func pluralized(_ value: Int, _ unit: String) -> String {
    value == 1 ? unit : "\(unit)s"
}

private func clockText(_ minutes: Int) -> String {
    String(format: "%02d:%02d", minutes / 60, minutes % 60)
}

private func ordinalText(_ n: Int) -> String {
    let suffix: String
    switch (n % 100, n % 10) {
    case (11...13, _): suffix = "th"
    case (_, 1): suffix = "st"
    case (_, 2): suffix = "nd"
    case (_, 3): suffix = "rd"
    default: suffix = "th"
    }
    return "\(n)\(suffix)"
}

/// "a, b and c".
func joinedWords(_ words: [String]) -> String {
    guard words.count > 1 else { return words.first ?? "" }
    return words.dropLast().joined(separator: ", ") + " and " + words[words.count - 1]
}

private func intervalText(_ job: AutomationJob) -> String {
    let lo = intervalParts(job.everySecs)
    var text: String
    if job.everyMaxSecs > job.everySecs {
        let hi = intervalParts(job.everyMaxSecs)
        text = lo.unit == hi.unit
            ? "Every \(lo.value)–\(hi.value) \(pluralized(hi.value, hi.unit))"
            : "Every \(lo.value) \(pluralized(lo.value, lo.unit)) to \(hi.value) \(pluralized(hi.value, hi.unit))"
    } else {
        text = lo.value == 1 ? "Every \(lo.unit)" : "Every \(lo.value) \(pluralized(lo.value, lo.unit))"
    }
    if let from = job.fromMinutes, let until = job.untilMinutes {
        text += " between \(clockText(from)) and \(clockText(until))"
    }
    if !job.days.isEmpty {
        text += " on " + job.days.map { $0.prefix(1).uppercased() + String($0.dropFirst()) }
            .joined(separator: ", ")
    }
    return text
}

/// Days that aren't weekdays: "on the 1st and last day of every month", "on
/// the first Mon of every month", "on 2026-10-20". Nil for a weekday schedule.
private func automationDateRulePhrase(_ job: AutomationJob) -> String? {
    if !job.onDates.isEmpty { return "on " + joinedWords(job.onDates) }
    if !job.nth.isEmpty {
        let of = job.nthOf.count == 3 ? job.nthOf.prefix(1).uppercased() + job.nthOf.dropFirst() : job.nthOf
        return "on the \(job.nth) \(of) of every month"
    }
    guard !job.monthDays.isEmpty || job.lastDay else { return nil }
    var words = job.monthDays.map(ordinalText)
    if job.lastDay { words.append("last day") }
    return "on the \(joinedWords(words)) of every month"
}

/// "When CI fails on main", "When api crashes", "When an agent finishes in
/// docs-site, once a day", "When a PR into main gets a review", "When an email
/// arrives in Personal matching from:billing", "When an issue gets the agent
/// label in Linear": what starts an event's job,
/// worded as the desktop words it (jobsEvents.ts).
private func automationEventText(_ job: AutomationJob) -> String {
    let text: String
    switch job.eventOn {
    case "ciFailed":
        text = job.eventBranches.isEmpty ? "When CI fails" : "When CI fails on \(orWords(job.eventBranches))"
    case "serviceCrashed":
        text = job.eventServices.isEmpty ? "When a service crashes" : "When \(orWords(job.eventServices)) crashes"
    case "prReviewed":
        text = "When \(pullRequestWords(job)) gets a review"
    case "prOpened":
        text = "When \(pullRequestWords(job)) is opened"
    case "mailReceived":
        text = "When an email arrives"
            + (job.eventAccount.isEmpty ? "" : " in \(job.eventAccount)")
            + (job.eventSearch.isEmpty ? "" : " matching \(job.eventSearch)")
    case "issueLabeled", "issueAssigned":
        text = (job.eventOn == "issueAssigned"
            ? "When an issue is assigned to me"
            : "When an issue gets the \(orWords(job.eventLabels)) label")
            + linearWords(job)
    case "agentFinished":
        text = job.eventFrom.isEmpty ? "When an agent finishes" : "When an agent finishes in \(orWords(job.eventFrom))"
    // One a newer Mac knows.
    default:
        text = "On an event"
    }
    return job.eventAtMost == "day" ? "\(text), once a day" : text
}

/// "a PR", or "a PR into main or release": the branches name what it merges into.
private func pullRequestWords(_ job: AutomationJob) -> String {
    job.eventBranches.isEmpty ? "a PR" : "a PR into \(orWords(job.eventBranches))"
}

/// " in Linear", or " in Linear's ENG team": where an issue event's issues are,
/// when that isn't the repository itself.
private func linearWords(_ job: AutomationJob) -> String {
    guard job.eventTracker == "linear" else { return "" }
    return job.eventTeam.isEmpty ? " in Linear" : " in Linear's \(job.eventTeam) team"
}

/// "a, b or c".
private func orWords(_ words: [String]) -> String {
    guard let last = words.last, words.count > 1 else { return words.first ?? "" }
    return words.dropLast().joined(separator: ", ") + " or " + last
}

func automationScheduleText(_ job: AutomationJob) -> String {
    switch job.scheduleMode {
    case "manual": return "Manual"
    case "event": return automationEventText(job)
    case "cron": return "Cron \(job.cron)"
    case "interval": return intervalText(job)
    default: break
    }
    let time = automationTimePhrase(job)
    if let rule = automationDateRulePhrase(job) {
        if job.times > 1 { return "\(job.times) times \(rule) \(time)" }
        if !job.onDates.isEmpty { return "Once, \(rule) \(time)" }
        return rule.prefix(1).uppercased() + rule.dropFirst() + " " + time
    }
    let days = automationDayPhrase(job)
    guard job.times > 1 else { return days.prefix(1).uppercased() + days.dropFirst() + " " + time }
    return "\(job.times) times \(days == "every day" ? "a day" : "on \(days)") \(time)"
}

/// Which days the job runs on: "every day", "Mon, Thu", "2 random weekdays".
private func automationDayPhrase(_ job: AutomationJob) -> String {
    guard job.pickDays > 0 else {
        if job.days.isEmpty { return "every day" }
        return job.days.map { $0.prefix(1).uppercased() + String($0.dropFirst()) }
            .joined(separator: ", ")
    }
    let set = Set(job.days)
    let s = job.pickDays == 1 ? "" : "s"
    let noun: String
    if set == ["mon", "tue", "wed", "thu", "fri"] {
        noun = "weekday\(s)"
    } else if set == ["sat", "sun"] {
        noun = "weekend day\(s)"
    } else {
        noun = "day\(s)"
    }
    return "\(job.pickDays) random \(noun) a week"
}

/// When in the day: "at 09:00", "at 09:00 and 17:30", or the window a random
/// time is drawn from.
private func automationTimePhrase(_ job: AutomationJob) -> String {
    guard let until = job.untilMinutes else {
        return "at " + joinedWords(([job.atMinutes] + job.alsoAtMinutes).map(clockText))
    }
    return "between \(clockText(job.atMinutes)) and \(clockText(until))"
}

// MARK: - Status

/// Why a job that can't run can't.
func automationInvalidText(_ job: AutomationJob) -> String {
    job.error.isEmpty ? "Invalid automation" : job.error
}

func automationStatusText(_ job: AutomationJob, machines: [AutomationMachine] = []) -> String {
    if !job.valid { return automationInvalidText(job) }
    if let ask = job.asks.first {
        let waiting = job.asks.count > 1 ? "\(job.asks.count) questions waiting" : automationWaitingLabel
        return "\(waiting) · \(ask.summary)"
    }
    if job.running { return "Running" }
    if !job.enabled { return "Off · \(automationScheduleText(job))" }
    if automationLastRunFailed(job) { return automationFailureText(job) }
    if let next = AutomationNextRun(job, known: machines) { return "\(automationScheduleText(job)) · \(next.inList())" }
    return automationScheduleText(job)
}

func automationStatusColor(_ job: AutomationJob) -> Color {
    if !job.valid { return .red }
    if job.ask != nil { return .orange }
    if job.running { return .blue }
    if !job.enabled || job.lastRunWasTurnedAway { return .secondary }
    return automationLastRunColor(job)
}

let automationWaitingLabel = "Waiting for your answer"

/// An entry's color: a question still open outranks how the run itself ended,
/// and a finished run whose checks failed is a failure.
func automationEntryColor(_ entry: AutomationHistoryEntry) -> Color {
    if entry.waiting { return .orange }
    if entry.checkFailed { return .red }
    return automationResultColor(entry.result)
}

/// How the last run ended, once its own check has had a say.
func automationLastRunLabel(_ job: AutomationJob) -> String {
    automationLastRunTrouble(job) == .checksFailed
        ? automationChecksFailedLabel : automationResultLabel(job.lastResult)
}

func automationLastRunColor(_ job: AutomationJob) -> Color {
    automationLastRunTrouble(job) == nil ? automationResultColor(job.lastResult) : .red
}

func automationResultColor(_ result: String) -> Color {
    if automationFailedResults.contains(result) { return .red }
    switch result {
    case "completed", "found-work": return .green
    case "skipped-overlap", "skipped-pending-copy", "skipped-capacity", "skipped-ci-rounds", "skipped-review-rounds",
         "pending-window":
        return .orange
    default: return .secondary
    }
}

func automationResultLabel(_ result: String) -> String {
    switch result {
    case "nothing-to-do": return "Nothing to do"
    case "found-work": return "Found work"
    case "completed": return "Done"
    case "error": return "Problem during the run"
    case "canceled": return "Stopped"
    case "timed-out": return "Stopped — ran too long"
    case "context-full": return "Conversation full"
    case "skipped-overlap": return "Skipped — still running"
    case "skipped-pending-copy": return "Skipped — the last run's copy was still there"
    case "skipped-capacity": return "Waiting — other automations were running"
    case "skipped-ci-rounds": return "Skipped — CI still fails"
    case "skipped-review-rounds": return "Skipped — only bots reviewed"
    case "pending-window": return "Waiting for the app window"
    default: return result.isEmpty ? "No runs yet" : result
    }
}

/// What a finished run is called once its own check has had a say. "Done" alone
/// says the agent exited, not that it did what it was asked.
func automationEntryLabel(_ entry: AutomationHistoryEntry) -> String {
    if entry.waiting { return automationWaitingLabel }
    if entry.onAnswer { return entry.result == "completed" ? "Answered" : "Answer didn't go through" }
    let base = automationResultLabel(entry.result)
    guard entry.result == "completed", let verified = entry.verified else { return base }
    return verified ? "\(base) — checks passed" : "\(base) — checks failed"
}

/// The opening line of a run's answer or a job's prompt, for the rows that stand
/// in for them. Markdown marks and the bullet go — they are layout, not words.
func automationFirstLine(_ text: String) -> String? {
    for raw in text.split(separator: "\n", omittingEmptySubsequences: true) {
        let line = withoutBullet(automationPlainText(withoutBullet(String(raw)), read: 1400))
        if line.count > 1 { return String(line.prefix(140)) }
    }
    return nil
}

private func withoutBullet(_ line: String) -> String {
    line.replacingOccurrences(of: "^\\s*[-•*]+(\\s+|$)", with: "", options: .regularExpression)
}

// MARK: - Dates

func automationDateText(_ seconds: Int) -> String {
    Date(timeIntervalSince1970: TimeInterval(seconds)).formatted(.relative(presentation: .named))
}

/// When a job runs next. One whose time has come but that hasn't started yet, held
/// back or waiting its turn, runs in a moment.
func automationNextRunText(_ seconds: Int, now: Date = Date()) -> String {
    TimeInterval(seconds) <= now.timeIntervalSince1970 ? "in a moment" : automationDateText(seconds)
}

/// "Today at 10:00" / "Mon at 10:00" / "Jul 24 at 10:00" — the clock time, on the
/// day named the way you'd say it out loud. Beyond a week the weekday stops
/// being an anchor, so it gives the date instead.
func automationClockText(_ seconds: Int) -> String {
    let date = Date(timeIntervalSince1970: TimeInterval(seconds))
    let time = date.formatted(date: .omitted, time: .shortened)
    let cal = Calendar.current
    let day: String
    if cal.isDateInToday(date) { day = "Today" }
    else if cal.isDateInTomorrow(date) { day = "Tomorrow" }
    else if cal.isDateInYesterday(date) { day = "Yesterday" }
    else {
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: Date()),
                                      to: cal.startOfDay(for: date)).day ?? 0
        day = abs(days) < 7
            ? date.formatted(.dateTime.weekday(.abbreviated))
            : date.formatted(.dateTime.month(.abbreviated).day())
    }
    return "\(day) at \(time)"
}

func automationDurationText(_ seconds: Int) -> String {
    Duration.seconds(seconds)
        .formatted(.units(allowed: [.hours, .minutes, .seconds], width: .condensedAbbreviated))
}

/// "45s" / "4m 12s" / "1h 03m" — a clock that ticks in place, short enough to
/// sit in a status pill without resizing it every second.
func automationElapsedText(since seconds: Int, now: Date) -> String {
    let elapsed = max(0, Int(now.timeIntervalSince1970) - seconds)
    if elapsed < 60 { return "\(elapsed)s" }
    if elapsed < 3600 { return String(format: "%dm %02ds", elapsed / 60, elapsed % 60) }
    return String(format: "%dh %02dm", elapsed / 3600, (elapsed % 3600) / 60)
}
