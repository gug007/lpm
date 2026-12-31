import Foundation

/// Whether the run is a command that went wrong by itself, not one somebody stopped.
func automationCommandFailed(_ entry: AutomationHistoryEntry, runKind: String) -> Bool {
    runKind == "cmd" && ["error", "timed-out"].contains(entry.result)
}

/// What a failed command's run says under its title: the first line it printed that
/// reads as an error, or its last one when none does.
func automationFailedLine(_ entry: AutomationHistoryEntry, runKind: String) -> String? {
    guard automationCommandFailed(entry, runKind: runKind), let log = automationCommandLog(entry.output) else { return nil }
    let lines = log.components(separatedBy: "\n")
    return (lines.first { LogSeverity.of($0) == .error } ?? lines.last)?.trimmingCharacters(in: .whitespaces)
}
