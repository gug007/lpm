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
    @State private var watch = AutomationReplyWatch()
    /// When the run opened on `liveRun` started; the run it lands in ends after it.
    @State private var liveSince: Int?
    /// The run going now, opened from the page of another one.
    @State private var watching: Int?
    /// Run again was pressed, and its run opens once the Mac has started it.
    @State private var runningAgain = false
    /// The tab a fix was handed to.
    @State private var fixTab: TerminalInfo?

    private var isLive: Bool { rootAt == Self.liveRun }
    private var key: String { model.automationKey(project, jobId) }
    private var job: AutomationJob? { automationMatching(model.automations, project, jobId) }
    private var here: AutomationRunHere {
        job?.runHere(project) ?? AutomationRunHere(running: false, since: nil, step: "", inName: "",
                                                   takeOverIn: "", run: nil)
    }
    /// The run opened on `liveRun` is still the one going.
    private var liveRunGoes: Bool {
        isLive && here.running && (here.run == nil || liveSince == nil || here.since == liveSince)
    }
    private var owner: Project? { model.projects.first { $0.name == project } }
    private var threads: [AutomationThread] { automationThreads(model.automationHistory[key] ?? []) }
    private var composerId: String { "automation:\(project):\(jobId):\(rootAt)" }

    private func thread(in threads: [AutomationThread]) -> AutomationThread? {
        guard isLive else { return threads.first { $0.root.at == rootAt } }
        guard !liveRunGoes, let since = liveSince else { return nil }
        return threads.filter { $0.tail.at >= since }.max { $0.tail.at < $1.tail.at }
    }

    var body: some View {
        let here = self.here
        let threads = self.threads
        let thread = self.thread(in: threads)
        let entries = thread?.entries ?? []
        let live = model.automationLiveOutput[key]?.text ?? ""
        let scene = AutomationReplyScene(thread: thread, here: here,
                                         historyReads: model.automationHistoryReads[key] ?? 0)
        let reply = watch.reply(in: scene)
        // An older Mac doesn't say that the run going now is another one's.
        let otherRun = thread != nil && scene.live == nil && reply == nil ? here.run : nil
        let sending = reply != nil || here.running || model.automationPending.contains(key)
        FollowingScrollView(follow: AutomationProgress(entries: entries.count,
                                                      live: otherRun == nil ? live : nil),
                            sending: reply == nil ? [] : ["reply"]) {
            LazyVStack(alignment: .leading, spacing: 24) {
                ForEach(entries) { entry in
                    AutomationMessage(entry: entry, isRoot: entry.at == thread?.root.at,
                                      sourceID: "\(key):\(entry.at)",
                                      title: job?.displayName ?? "Automation",
                                      subtitle: model.projectLabel(project),
                                      project: project,
                                      jobId: jobId,
                                      runKind: job?.runKind ?? "",
                                      agent: automationAgentAddressed(job?.agent ?? ""),
                                      sending: sending,
                                      onSendCheck: checkSend(entry, last: thread?.tail.at, waiting: reply != nil))
                }
                if let reply {
                    AutomationReplyUnderWay(text: reply.text, here: here, live: live)
                } else if liveRunGoes || (here.running && here.run == nil && !live.isEmpty) {
                    AutomationLiveRunBody(here: here, runKind: job?.runKind ?? "", live: live)
                }
                if let job, let thread, reply == nil, scene.live == nil, !here.running {
                    if owner != nil, model.canLaunchAgents, automationOffersFix(job, threads, thread) {
                        AutomationFixRows(project: project, prompt: { automationFixPrompt(job, thread.root) }) {
                            fixTab = $0
                        }
                    }
                    AutomationRunActions(job: job, project: project, threads: threads, thread: thread) {
                        runningAgain = true
                        model.runAutomation(job, in: project)
                    }
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .controlSize(.small)
                    .font(.subheadline.weight(.medium))
                }
                if let job, liveRunGoes || reply != nil {
                    ForEach(job.runningRunAsks(in: project)) { ask in
                        AutomationAskCard(ask: ask, project: ask.project, jobId: job.id)
                    }
                }
            }
            .padding(16)
            .background(SpeechDragWatcher { model.speech.follow.leave() })
        }
        .background(Color(.systemGroupedBackground).ignoresSafeArea())
        .modifier(SpeechBarInset(store: model.speech, background: Color(.systemGroupedBackground)))
        .safeAreaInset(edge: .top, spacing: 0) {
            if let otherRun {
                AutomationOtherRunBar(run: otherRun) {
                    watching = automationThread(answeredBy: otherRun, in: threads)?.root.at ?? Self.liveRun
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if job?.runKind == "prompt" {
                TerminalComposer(
                    store: model.composerStore(for: composerId, project: project,
                                               label: job?.displayName ?? jobId),
                    onSend: sendFollowup,
                    terminalTools: false,
                    disabled: sending,
                    placeholder: otherRun.map(automationOtherRunHint)
                        ?? (sending ? "Automation is running…"
                            : entries.contains(where: \.waiting) ? "Answer above, or reply in your own words"
                            : "Reply to this run"),
                    fullHeight: composerRoom
                )
            }
        }
        .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { composerRoom = $0 }
        .ownsBottomEdge()
        .navigationTitle(job?.displayName ?? "Automation chat")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let job, here.run != nil, liveRunGoes || scene.live != nil {
                ToolbarItem(placement: .primaryAction) {
                    Button("Stop") {
                        Haptics.tap()
                        model.stopAutomation(job, in: project)
                    }
                    .tint(.red)
                    .disabled(here.stopping || model.automationPending.contains(key))
                }
            }
        }
        .navigationDestination(item: $watching) { rootAt in
            AutomationConversationView(project: project, jobId: jobId, rootAt: rootAt)
                .environment(model)
        }
        .navigationDestination(item: $fixTab) { term in
            if let owner { TerminalScreen(term: term, project: owner).environment(model) }
        }
        .task {
            if isLive, liveSince == nil { liveSince = here.since ?? 0 }
            // Opening a run reads it, and everything under it. Arriving on the
            // automation's page reads nothing, so its list keeps pointing at what
            // still hasn't been looked at.
            if let job, let thread, automationThreadUnread(thread) {
                model.markAutomationSeen(job, upTo: thread.tail.at, in: project)
            }
            model.loadAutomationHistory(project: project, jobId: jobId)
            model.loadAutomationLiveOutput(project: project, jobId: jobId)
        }
        // Another run's output isn't shown here, so nothing asks for it.
        .task(id: here.running && otherRun == nil) {
            guard here.running, otherRun == nil else { return }
            while !Task.isCancelled {
                model.loadAutomationLiveOutput(project: project, jobId: jobId)
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
        .onChange(of: here.running ? here.since ?? 0 : nil) { old, _ in
            if old != nil { model.loadAutomationHistory(project: project, jobId: jobId) }
        }
        .onChange(of: here.running) { _, running in
            guard running, runningAgain else { return }
            runningAgain = false
            watching = Self.liveRun
        }
        .onChange(of: model.automationError) { _, error in
            if error != nil { runningAgain = false }
        }
        // The page under this one can't show its alert while covered.
        .automationErrorAlert()
        .onChange(of: scene, initial: true) { _, scene in watch.see(scene) }
        .onChange(of: model.automationFollowupError[key]) { _, error in
            if error != nil { watch.fail() }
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
    private func checkSend(_ entry: AutomationHistoryEntry, last: Int?, waiting: Bool) -> (() -> Void)? {
        guard entry.checkFailed, job?.runKind == "prompt", !waiting, last == entry.at else { return nil }
        return { sendFollowup(automationCheckPrompt(entry)) }
    }

    private func sendFollowup(_ message: String) {
        guard let job, let thread = thread(in: threads) else { return }
        watch.send(message, after: thread)
        model.sendAutomationFollowup(project: project, jobId: jobId, at: thread.tail.at, message: message,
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
    let runKind: String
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
                AutomationMessageBubble(text: entry.question)
            }
            if !quiet { AutomationMessageMeta(entry: entry) }
            if automationIsCommandOutput(entry, runKind: runKind) {
                AutomationCommandOutput(raw: entry.output)
            } else if !entry.output.isEmpty {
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
            if !entry.startedBy.isEmpty { Text(entry.startedBy).lineLimit(2).layoutPriority(-1) }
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
