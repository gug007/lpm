import SwiftUI

/// The automations list's filter, as the desktop's.
enum AutomationListFilter: Hashable {
    case all, needsYou, failed

    func keeps(_ job: AutomationJob) -> Bool {
        switch self {
        case .all: true
        case .needsYou: automationNeedsAnswer(job)
        case .failed: automationFailed(job)
        }
    }
}

/// What the row waits on the user for, as the button that does it.
enum AutomationRowAction {
    case answer, fix, retry

    init?(_ job: AutomationJob) {
        switch automationStanding(job) {
        case .needsYou: self = .answer
        case .cantRun: self = .fix
        case .checksFailed, .failed: self = .retry
        case nil: return nil
        }
    }
}

let automationChecksFailedLabel = "Checks failed"

/// What a row needs from you, as the desktop list marks it: a question waiting
/// ("Needs you"), a failed last run, or a job that can't run — a tinted word
/// ahead of the line, which stays in the body color. One that's off has none.
struct AutomationRowChip {
    let label: String
    let color: Color
    let text: String
    /// What a question does by itself, and when, for the clock it's read at.
    var deadline: (Date) -> String = { _ in "" }

    init?(_ job: AutomationJob) {
        if job.valid, !job.enabled { return nil }
        switch automationStanding(job) {
        case .cantRun:
            label = "Can't run"
            color = .red
            text = automationInvalidText(job)
        case .needsYou:
            label = job.asks.count > 1 ? "\(job.asks.count) questions" : "Needs you"
            color = .orange
            text = job.asks.first?.summary ?? ""
            if let ask = job.asks.first, ask.expiresAt != nil {
                deadline = { automationAskDeadlineShort(ask, now: $0) }
            }
        case .checksFailed:
            label = job.failedStreak?.label ?? automationChecksFailedLabel
            color = .red
            text = automationFailingText(job, only: automationChecksFailedText(job))
        case .failed:
            label = job.failedStreak?.label ?? "Failed"
            color = .red
            text = automationFailingText(job, only: automationFailureText(job))
        case nil:
            return nil
        }
    }
}

/// One that keeps failing starts with when it last worked, in place of how the
/// newest failure went.
func automationFailingText(_ job: AutomationJob, only: String) -> String {
    guard let worked = job.failedStreak?.workedText() else { return only }
    let reason = automationLastRunTrouble(job) == .failed ? job.lastNote.map { automationNoteLine($0) } ?? "" : ""
    return "\(worked) · \(reason.isEmpty ? only : reason)"
}

/// The run did its work, but the command that checks it said no: "pnpm test failed
/// after the run · Updated zod to 4.2".
func automationChecksFailedText(_ job: AutomationJob) -> String {
    let command = job.lastVerifyCommand.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    let text = "\(command.isEmpty ? "The check" : automationMiddleCut(command, max: 48)) failed after the run"
    guard let note = job.lastNote.map({ automationNoteLine($0) }), !note.isEmpty else { return text }
    return "\(text) · \(note)"
}

/// Cuts the middle out of a long command so both ends stay readable, as the
/// desktop's `middleTruncate`.
func automationMiddleCut(_ text: String, max: Int) -> String {
    guard text.count > max else { return text }
    let head = Int(Double(max - 1) * 0.45)
    return "\(text.prefix(head))…\(text.suffix(max - 1 - head))"
}

/// A failed row says how long the run went and why it stopped, as the desktop
/// does: "Problem during the run after 1m 1s · The check couldn't run: …".
func automationFailureText(_ job: AutomationJob) -> String {
    if automationLastRunTrouble(job) == .checksFailed { return automationChecksFailedText(job) }
    var text = automationResultLabel(job.lastResult)
    if let secs = job.lastDurationSecs, secs > 0 { text += " after \(automationRunLengthText(secs))" }
    guard let note = job.lastNote.map({ automationNoteLine($0) }), !note.isEmpty else { return text }
    return "\(text) · \(note)"
}

/// "12s", "4m", "4m 30s", "1h 12m", "1h" — how long a run took.
func automationRunLengthText(_ secs: Int) -> String {
    if secs < 60 { return "\(max(0, secs))s" }
    let mins = secs / 60
    if mins < 60 {
        let rest = secs % 60
        return rest > 0 ? "\(mins)m \(rest)s" : "\(mins)m"
    }
    let rest = mins % 60
    return rest > 0 ? "\(mins / 60)h \(rest)m" : "\(mins / 60)h"
}

/// A run's words on one line: citation markers and code blocks dropped, markdown
/// read as the text it says.
func automationNoteLine(_ text: String, max: Int = 240) -> String {
    let rules: [(String, String)] = [
        ("[ \\t]*\\uE200[^\\uE201]*\\uE201", ""),
        ("[\\uE200-\\uE2FF]", ""),
    ]
    var flat = text
    for (pattern, template) in rules {
        flat = flat.replacingOccurrences(of: pattern, with: template, options: .regularExpression)
    }
    flat = automationPlainText(flat, read: max * 10)
    guard flat.count > max else { return flat }
    return String(flat.prefix(max)).trimmingCharacters(in: .whitespaces) + "…"
}
