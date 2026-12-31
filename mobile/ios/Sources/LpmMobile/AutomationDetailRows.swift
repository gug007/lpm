import SwiftUI

/// The one line that answers "what is this doing right now" — running (with a
/// clock), paused, broken, or waiting for a moment it names.
struct AutomationStatusPill: View {
    let job: AutomationJob
    let project: String
    var machines: [AutomationMachine] = []

    var body: some View {
        if job.running, !job.isStopping, job.ask == nil, let since = job.runHere(project).since ?? job.runningSince {
            TimelineView(.periodic(from: .now, by: 1)) { context in
                pill(text: "Running for \(automationElapsedText(since: since, now: context.date))")
            }
        } else {
            pill(text: text)
        }
    }

    private func pill(text: String) -> some View {
        HStack(spacing: 7) {
            if job.running, job.ask == nil {
                ProgressView().controlSize(.mini)
            } else {
                Circle().fill(tint).frame(width: 8, height: 8)
            }
            Text(text)
                .font(.footnote.weight(.medium))
                .lineLimit(1)
                .minimumScaleFactor(0.85)
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 7)
        .background(tint.opacity(0.15), in: Capsule())
        .foregroundStyle(job.valid ? Color.primary : Color.red)
    }

    private var onHold: Bool { job.copyHold(in: project) != nil }

    private var text: String {
        if !job.valid { return "Can't run" }
        if job.ask != nil { return automationWaitingLabel }
        if job.isStopping { return "Stopping…" }
        if job.running { return "Running" }
        if !job.enabled { return "Off" }
        if onHold { return "On hold" }
        if job.isPaused(in: project) { return "Paused" }
        if let next = AutomationNextRun(job, known: machines) { return "Next run \(next.relative())" }
        if job.scheduleMode == "event" || job.nextFireAt != nil { return automationScheduleText(job) }
        return "No run scheduled"
    }

    private var tint: Color {
        if !job.valid { return .red }
        if job.ask != nil { return .orange }
        if job.isStopping { return .secondary }
        if job.running { return .blue }
        if !job.enabled || onHold || job.isPaused(in: project) { return .orange }
        return job.nextFireAt == nil ? .secondary : .green
    }
}

/// The row a folded group leaves behind: what it holds, and the one fact you'd
/// have opened it for. Nothing here is worth a tap on its own.
struct AutomationGroupLabel: View {
    let title: String
    let value: String

    var body: some View {
        HStack(spacing: 10) {
            Text(title)
            Spacer(minLength: 8)
            Text(value)
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .truncationMode(.tail)
        }
    }
}

/// A moment on the right of a row: the clock time it happened, and underneath
/// how long ago that was — one is precise, the other is the one you feel.
struct AutomationTimeRow: View {
    let title: String
    let value: String
    let detail: String
    var tint: Color = .secondary

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title)
            Spacer(minLength: 12)
            VStack(alignment: .trailing, spacing: 2) {
                Text(value).foregroundStyle(.secondary)
                Text(detail).font(.caption).foregroundStyle(tint)
            }
            .multilineTextAlignment(.trailing)
        }
    }
}

struct AutomationHistoryRow: View {
    let thread: AutomationThread
    let runKind: String
    /// The run landed after the automation was last read — it keeps its marker
    /// until this row is opened.
    var unread: Bool = false

    private var entry: AutomationHistoryEntry { thread.tail }

    /// An agent answer opens with its point, so its first line previews well; a
    /// command's log opens with boilerplate, and only one that failed says a line of it.
    private var preview: String? {
        runKind == "prompt" ? automationFirstLine(entry.output) : automationFailedLine(entry, runKind: runKind)
    }

    private var meta: String {
        var parts = [automationClockText(entry.at)]
        if !thread.root.startedBy.isEmpty { parts.append(thread.root.startedBy) }
        if !thread.root.ranOn.isEmpty { parts.append("on \(thread.root.ranOn)") }
        if let duration = entry.durationSecs, duration > 0 {
            parts.append(automationDurationText(duration))
        }
        if let cost = entry.costUsd, cost > 0 { parts.append(formatUsd(cost)) }
        if entry.count > 1, entry.result != automationSkippedForCopy { parts.append("×\(entry.count)") }
        if !thread.replies.isEmpty {
            parts.append("\(thread.replies.count) repl\(thread.replies.count == 1 ? "y" : "ies")")
        }
        if !entry.copy.isEmpty { parts.append(entry.copy) }
        return parts.joined(separator: " · ")
    }

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Circle()
                .fill(thread.waiting ? Color.orange : automationEntryColor(entry))
                .frame(width: 8, height: 8)
                .padding(.top, 6)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(thread.waiting ? automationWaitingLabel : automationEntryLabel(entry))
                        .font(.subheadline.weight(unread ? .semibold : .medium))
                        .lineLimit(1)
                    if unread {
                        Text("New")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(Color.accentColor)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color.accentColor.opacity(0.15), in: Capsule())
                    }
                }
                if let preview {
                    Text(preview)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
                Text(meta)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .padding(.vertical, 3)
    }
}

/// The tail of a run that is still going. Capped to the last handful of lines so
/// a chatty agent can't push the rest of the page off screen, with each run of
/// tool steps folded onto one line so what the agent said stays in view.
struct AutomationLiveTail: View {
    let text: String
    /// A command's output keeps its lines and spaces.
    var command = false

    var body: some View {
        if command, let printed = automationCommandTail(text) {
            AutomationCommandBox(text: printed)
        } else if command || text.isEmpty {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text("Waiting for output…").font(.subheadline).foregroundStyle(.secondary)
            }
        } else {
            Text(automationLiveTail(text))
                .font(.system(.caption2, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
