import SwiftUI
import UIKit

/// One run of an automation as a conversation: what it was asked, what it said,
/// and the replies that continued it. Opened on `liveRun`, it's the run still
/// going, streaming with its question at the end, until it lands in a run of its own.
struct AutomationConversationView: View {
    @Environment(AppModel.self) private var model
    let project: String
    let jobId: String
    let rootAt: Int

    static let liveRun = -1

    @State private var composerRoom: CGFloat = 0
    @State private var pendingMessage: String?
    @State private var pendingBaseCount = 0
    /// When the run opened on `liveRun` started; the run it lands in ends after it.
    @State private var liveSince: Int?

    private var isLive: Bool { rootAt == Self.liveRun }
    private var key: String { model.automationKey(project, jobId) }
    private var job: AutomationJob? { automationMatching(model.automations, project, jobId) }
    private var thread: AutomationThread? {
        let threads = automationThreads(model.automationHistory[key] ?? [])
        guard isLive else { return threads.first { $0.root.at == rootAt } }
        guard job?.running != true, let since = liveSince else { return nil }
        return threads.filter { $0.tail.at >= since }.max { $0.tail.at < $1.tail.at }
    }
    private var entries: [AutomationHistoryEntry] { thread?.entries ?? [] }
    private var composerId: String { "automation:\(project):\(jobId):\(rootAt)" }
    private var isSending: Bool {
        pendingMessage != nil || job?.running == true || model.automationPending.contains(key)
    }

    var body: some View {
        let rootAt = thread?.root.at
        FollowingScrollView(follow: AutomationProgress(entries: entries.count,
                                                      live: model.automationLiveOutput[key]?.text),
                            returnToEnd: pendingMessage != nil) {
            LazyVStack(alignment: .leading, spacing: 24) {
                ForEach(entries) { entry in
                    AutomationMessage(entry: entry, isRoot: entry.at == rootAt,
                                      sourceID: "\(key):\(entry.at)",
                                      title: job?.displayName ?? "Automation",
                                      subtitle: model.projectLabel(project),
                                      project: project,
                                      jobId: jobId,
                                      agent: automationAgentAddressed(job?.agent ?? ""),
                                      sending: isSending,
                                      onSendCheck: checkSend(entry))
                }
                if let pendingMessage {
                    AutomationPendingMessage(message: pendingMessage,
                                             live: model.automationLiveOutput[key]?.text ?? "")
                } else if job?.running == true,
                          let live = model.automationLiveOutput[key]?.text,
                          !live.isEmpty {
                    AutomationLiveMessage(text: live)
                } else if isLive, job?.running == true {
                    HStack(spacing: 8) {
                        ProgressView().controlSize(.small)
                        Text("Nothing said yet — it's starting.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                if let job, isLive || pendingMessage != nil {
                    ForEach(job.runningRunAsks) { ask in
                        AutomationAskCard(ask: ask, project: ask.project, jobId: job.id)
                    }
                }
            }
            .padding(16)
            .background(SpeechDragWatcher { model.speech.follow.leave() })
        }
        .background(Color(.systemGroupedBackground).ignoresSafeArea())
        .modifier(SpeechBarInset(store: model.speech, background: Color(.systemGroupedBackground)))
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if job?.runKind == "prompt" {
                TerminalComposer(
                    store: model.composerStore(for: composerId, project: project,
                                               label: job?.displayName ?? jobId),
                    onSend: sendFollowup,
                    terminalTools: false,
                    disabled: isSending,
                    placeholder: isSending ? "Automation is running…"
                        : entries.contains(where: \.waiting) ? "Answer above, or reply in your own words"
                        : "Reply to this run",
                    fullHeight: composerRoom
                )
            }
        }
        .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { composerRoom = $0 }
        .ownsBottomEdge()
        .navigationTitle(job?.displayName ?? "Automation chat")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if isLive, liveSince == nil { liveSince = job?.runningSince ?? 0 }
            // Opening a run reads it, and everything under it. Arriving on the
            // automation's page reads nothing, so its list keeps pointing at what
            // still hasn't been looked at.
            if let job, let thread, automationThreadUnread(thread) {
                model.markAutomationSeen(job, upTo: thread.tail.at)
            }
            model.loadAutomationHistory(project: project, jobId: jobId)
            model.loadAutomationLiveOutput(project: project, jobId: jobId)
        }
        .task(id: job?.running) {
            guard job?.running == true else { return }
            while !Task.isCancelled {
                model.loadAutomationLiveOutput(project: project, jobId: jobId)
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
        .onChange(of: job?.running) { old, new in
            if old == true, new == false {
                model.loadAutomationHistory(project: project, jobId: jobId)
            }
        }
        .onChange(of: entries.count) { _, count in
            if pendingMessage != nil, count > pendingBaseCount { pendingMessage = nil }
        }
        .onChange(of: model.automationFollowupError[key]) { _, error in
            if error != nil { pendingMessage = nil }
        }
        .alert("Couldn't send message", isPresented: followupErrorPresented) {
            Button("OK", role: .cancel) { model.automationFollowupError[key] = nil }
        } message: {
            Text(model.automationFollowupError[key] ?? "")
        }
    }

    private var followupErrorPresented: Binding<Bool> {
        Binding(
            get: { model.automationFollowupError[key] != nil },
            set: { if !$0 { model.automationFollowupError[key] = nil } }
        )
    }

    /// A failed check goes back to the agent while it's the last word: once
    /// something followed it, what it said may no longer be so.
    private func checkSend(_ entry: AutomationHistoryEntry) -> (() -> Void)? {
        guard entry.checkFailed, job?.runKind == "prompt", pendingMessage == nil,
              thread?.tail.at == entry.at else { return nil }
        return { sendFollowup(automationCheckPrompt(entry)) }
    }

    private func sendFollowup(_ message: String) {
        guard let job, let tail = thread?.tail else { return }
        pendingBaseCount = entries.count
        pendingMessage = message
        model.sendAutomationFollowup(project: project, jobId: jobId, at: tail.at, message: message,
                                     agent: job.agent, model: job.model, effort: job.effort)
    }
}

/// What new in a run moves its conversation along: a finished turn, or more of
/// the live output.
private struct AutomationProgress: Equatable {
    let entries: Int
    let live: String?
}

private struct AutomationMessage: View {
    @Environment(AppModel.self) private var model
    let entry: AutomationHistoryEntry
    let isRoot: Bool
    /// Identifies this message to the reader, so its button knows whether the voice
    /// currently playing is its own.
    let sourceID: String
    let title: String
    let subtitle: String
    let project: String
    let jobId: String
    let agent: String
    let sending: Bool
    let onSendCheck: (() -> Void)?

    private var quiet: Bool { !isRoot && entry.result == "completed" && !entry.checkFailed }
    private var isReading: Bool { model.speech.isReading(sourceID) }

    private func read() {
        model.speech.toggle(id: sourceID, title: title, subtitle: subtitle, markdown: entry.output)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            // An answer to a question shows on the question itself.
            if !entry.question.isEmpty, entry.answerTo.isEmpty {
                HStack {
                    Spacer(minLength: 48)
                    Text(entry.question)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(Color(.secondarySystemGroupedBackground))
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .textSelection(.enabled)
                }
            }
            if !quiet { AutomationMessageMeta(entry: entry) }
            if !entry.output.isEmpty {
                MarkdownText(entry.output, speakingBlock: isReading ? model.speech.speakingBlock : nil,
                             follow: isReading ? model.speech.follow.token : nil,
                             onTapRead: isReading ? { model.speech.jump(block: $0, offset: 0) } : nil,
                             labels: true)
                HStack(spacing: 0) {
                    // The markdown source, so links and structure survive a paste elsewhere.
                    CopyIconButton(text: entry.output, label: "Copy message", size: CGSize(width: 30, height: 28),
                                   alignment: .leading, font: .system(size: 14), copiedTint: .accentColor)
                    if isReading {
                        SpeechReadingPill(action: read)
                    } else {
                        Menu {
                            SpeechQuickMenu(onRead: read)
                        } label: {
                            Image(systemName: "speaker.wave.2")
                                .font(.system(size: 14))
                                .foregroundStyle(Color.secondary)
                                .frame(width: 30, height: 28, alignment: .leading)
                                .contentShape(Rectangle())
                        } primaryAction: { read() }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Read aloud")
                    }
                }
            }
            if entry.checkFailed {
                AutomationCheckFailure(entry: entry, agent: agent, sending: sending, onSend: onSendCheck)
            }
            ForEach(entry.asks) { ask in
                AutomationAskCard(ask: ask, project: project, jobId: jobId)
            }
            if quiet { AutomationMessageMeta(entry: entry) }
        }
    }
}

private struct AutomationMessageMeta: View {
    let entry: AutomationHistoryEntry

    var body: some View {
        HStack(spacing: 7) {
            Circle().fill(automationEntryColor(entry)).frame(width: 7, height: 7)
            Text(automationEntryLabel(entry))
            if !entry.ranOn.isEmpty { Text("on \(entry.ranOn)") }
            if let duration = entry.durationSecs { Text(automationDurationText(duration)) }
            if let cost = entry.costUsd { Text(cost.formatted(.currency(code: "USD"))) }
            if entry.compacted { Text("Condensed") }
            Spacer()
            Text(automationClockText(entry.at))
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }
}

private struct AutomationPendingMessage: View {
    let message: String
    let live: String

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Spacer(minLength: 48)
                Text(message)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(Color(.secondarySystemGroupedBackground))
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text(live.isEmpty ? "Waiting for reply…" : "Replying…")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            if !live.isEmpty { AutomationLiveMessage(text: live) }
        }
    }
}

/// What a running agent has said so far, read like its finished messages: its
/// words in full, and each burst of tool calls folded onto one line.
private struct AutomationLiveMessage: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(automationLiveParts(text).enumerated()), id: \.offset) { _, part in
                switch part {
                case .text(let said):
                    MarkdownText(said)
                case .steps(let names):
                    Text("→ " + automationStepsLabel(names) + (names.count > 1 ? " · \(names.count) steps" : ""))
                        .font(.system(.caption, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous)
                            .stroke(Color(.separator)))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
