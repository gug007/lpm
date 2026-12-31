import Foundation

/// The lines of a run's output an agent is given.
private let automationFixLines = 100

/// Whether an agent can take the run on: a command that went wrong, had something to
/// say, and hasn't run again since.
func automationOffersFix(_ job: AutomationJob, _ threads: [AutomationThread], _ thread: AutomationThread) -> Bool {
    automationCommandFailed(thread.root, runKind: job.runKind)
        && automationIsCommandOutput(thread.root, runKind: job.runKind)
        && automationOffersRunAgain(threads, thread)
}

/// What an agent asked to fix a failed command is told: the automation, its command and
/// what it printed.
func automationFixPrompt(_ job: AutomationJob, _ entry: AutomationHistoryEntry) -> String {
    let how = entry.result == "timed-out" ? "it was stopped because it ran too long" : "it failed"
    let lines = (automationCommandLog(entry.output) ?? "").components(separatedBy: "\n")
    let said = lines.count > automationFixLines ? "The last \(automationFixLines) lines it printed:" : "What it printed:"
    return """
    The “\(job.displayName)” automation runs `\(job.summary)` in this project, and \(how). \(said)

    ```
    \(lines.suffix(automationFixLines).joined(separator: "\n"))
    ```

    Find the cause and fix it.
    """
}
