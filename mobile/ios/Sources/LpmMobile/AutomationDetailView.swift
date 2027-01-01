import SwiftUI

/// One automation's own page: what state it is in right now, when it next runs,
/// and every run it has made. The one thing you came to do — start or stop it —
/// sits in a pinned bar, so it stays in reach however far the history scrolls.
struct AutomationDetailView: View {
    @Environment(AppModel.self) private var model
    let jobId: String
    /// The project it was opened for.
    private let opened: String
    /// Another of a shared automation's projects, picked on the page.
    @State private var picked: String?

    init(project: String, jobId: String) {
        opened = project
        self.jobId = jobId
    }

    /// The project whose runs it shows.
    private var project: String { picked ?? opened }

    /// How many runs the history shows before it asks to be expanded.
    private static let historyPreview = 8

    @State private var editor: AutomationEditorContext?
    @State private var showAllRuns = false
    /// The run still going, open on its own page. Pushed from the list rather than
    /// from its section, which goes when the run ends: the page stays and shows the
    /// run it landed in.
    @State private var liveRunOpen = false
    /// The conversation the run going now is a reply in.
    @State private var replyOpen: Int?
    @State private var copyOpen: String?
    // Settings stay folded away so the runs — the reason you opened the page —
    // start near the top. Collapsed, each group still shows the one fact you'd
    // open it for. The choice is the reader's, and it sticks across automations.
    @AppStorage("automation.scheduleOpen") private var scheduleOpen = false
    @AppStorage("automation.setupOpen") private var setupOpen = false

    private var key: String { model.automationKey(project, jobId) }
    private var job: AutomationJob? { automationMatching(model.automations, project, jobId) }
    private var here: AutomationRunHere? { job?.runHere(project) }
    private var pending: Bool { model.automationPending.contains(key) }
    private var threads: [AutomationThread] {
        automationThreads(model.automationHistory[key] ?? []).sorted { $0.tail.at > $1.tail.at }
    }

    var body: some View {
        List {
            if let job {
                header(job)
                if let hold = job.copyHold(in: project) {
                    AutomationHoldSection(hold: hold) { copyOpen = $0 }
                }
                // The questions the automation is waiting on, wherever they wait;
                // the run still going shows its own.
                ForEach(job.asksOutsideRun(in: project)) { ask in
                    Section {
                        AutomationAskCard(ask: ask, project: ask.project, jobId: job.id, framed: false)
                            .id(ask.id)
                    }
                }
                Section {
                    if job.valid { onSwitch(job) }
                    schedule(job)
                    setup(job)
                    if let memory = job.memory {
                        AutomationMemoryRow(memory: memory, project: project, title: job.displayName)
                    }
                }
                if job.running {
                    AutomationLiveSection(job: job, project: project, onOpen: openLiveRun)
                }
            } else if model.automationsLoaded {
                Section {
                    ContentUnavailableView("Automation not found",
                                           systemImage: "clock.badge.questionmark",
                                           description: Text("It may have been removed or renamed."))
                }
            }
            history
        }
        .navigationDestination(isPresented: $liveRunOpen) {
            AutomationConversationView(project: project, jobId: jobId,
                                       rootAt: AutomationConversationView.liveRun)
                .environment(model)
        }
        .navigationDestination(item: $replyOpen) { rootAt in
            AutomationConversationView(project: project, jobId: jobId, rootAt: rootAt)
                .environment(model)
        }
        .navigationDestination(item: $copyOpen) { name in
            if let copy = model.projects.first(where: { $0.name == name }) {
                ProjectDetail(project: copy)
                    .environment(model)
            }
        }
        .navigationTitle(job?.displayName ?? "Automation")
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if let job { AutomationRunBar(job: job, project: project) }
        }
        .ownsBottomEdge()
        .toolbar {
            if let job {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        editor = .edit(job)
                    } label: {
                        Image(systemName: "pencil")
                    }
                    .accessibilityLabel("Edit automation")
                }
            }
        }
        .sheet(item: $editor) { context in
            AutomationEditorSheet(context: context)
                .environment(model)
        }
        .refreshable {
            await model.refreshAutomations()
            model.loadAutomationHistory(project: project, jobId: jobId)
        }
        .task(id: project) {
            model.loadAutomations()
            model.loadAutomationHistory(project: project, jobId: jobId)
            model.loadAutomationLiveOutput(project: project, jobId: jobId)
        }
        .task(id: here?.running) {
            guard here?.running == true else { return }
            while !Task.isCancelled {
                model.loadAutomationLiveOutput(project: project, jobId: jobId)
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
        .onChange(of: project) { showAllRuns = false }
        .onChange(of: opened) { picked = nil }
        .onChange(of: here?.running) { old, new in
            if old == true, new == false {
                model.loadAutomationHistory(project: project, jobId: jobId)
            }
        }
        .automationErrorAlert()
    }

    // MARK: Sections

    /// The name is already in the nav bar and stays there while the page scrolls,
    /// so the header spends its one row on what the bar can't say: where the job
    /// runs, and what it is doing right now.
    private func header(_ job: AutomationJob) -> some View {
        Section {
            HStack(spacing: 10) {
                Text(job.emoji.isEmpty ? "⏱️" : job.emoji)
                    .font(.title3)
                Text(automationScopeText(job))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer(minLength: 8)
                AutomationStatusPill(job: job, project: project, machines: model.automationMachines)
                    .layoutPriority(1)
            }

            if job.runTargets.count > 1 {
                AutomationProjectSwitch(job: job, project: project) { picked = $0 }
            }

            if !job.valid {
                Label(job.error.isEmpty ? "This automation can't run." : job.error,
                      systemImage: "exclamationmark.triangle.fill")
                    .font(.subheadline)
                    .foregroundStyle(.red)
            }
        }
    }

    @ViewBuilder
    private func onSwitch(_ job: AutomationJob) -> some View {
        if job.hasOnOffSwitch {
            Toggle("Automation on", isOn: Binding(
                get: { job.enabled },
                set: { enabled in
                    Haptics.tap()
                    model.setAutomationEnabled(job, enabled: enabled)
                }
            ))
            .disabled(!job.valid || pending)
        }
    }

    private func schedule(_ job: AutomationJob) -> some View {
        DisclosureGroup(isExpanded: $scheduleOpen) {
            if !job.valid { onSwitch(job) }
            if automationOnHold(job, project: project) {
                LabeledContent("Next run", value: automationHoldLabel(job, project: project))
            } else if job.isPaused(in: project), let pause = job.pauseNow {
                let until = pause.untilText()
                LabeledContent("Next run", value: "Paused \(until.isEmpty ? "until you resume" : until)")
            } else if let next = AutomationNextRun(job, known: model.automationMachines) {
                if let skips = next.skips { LabeledContent("Skips", value: automationClockText(skips)) }
                LabeledContent("Next run", value: next.onClock())
            }
            if automationQuietSinceLastRun(job), let quiet = job.quietAt {
                AutomationTimeRow(title: "Last check", value: automationClockText(quiet),
                                  detail: "Nothing new · \(automationDateText(quiet))")
            }
            if let last = job.lastRunAt {
                AutomationTimeRow(title: "Last run",
                                  value: automationClockText(last),
                                  detail: lastRunDetail(job, at: last),
                                  tint: job.lastRunWasTurnedAway ? .secondary : automationLastRunColor(job))
            }
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                AutomationGroupLabel(title: "Schedule", value: automationScheduleText(job))
                AutomationClockNote(job: job, known: model.automationMachines)
            }
        }
    }

    private func lastRunDetail(_ job: AutomationJob, at: Int) -> String {
        let when = automationDateText(at)
        guard !job.lastResult.isEmpty, !job.lastRunWasTurnedAway else { return when }
        return "\(automationLastRunLabel(job)) · \(when)"
    }

    @ViewBuilder
    private func setup(_ job: AutomationJob) -> some View {
        let showsAgent = job.runKind == "prompt"
        let showsTargets = job.runsIn.count > 1
        let runsOn = AutomationMachines.label(job, choices: model.automationMachines)
        if !job.summary.isEmpty || showsAgent || job.duplicate || showsTargets || runsOn != nil {
            DisclosureGroup(isExpanded: $setupOpen) {
                if !job.summary.isEmpty {
                    Text(job.summary)
                        .font(job.runKind == "cmd"
                              ? .system(.subheadline, design: .monospaced) : .subheadline)
                        .textSelection(.enabled)
                }
                if showsAgent {
                    LabeledContent("Agent", value: automationAgentText(job))
                }
                if job.duplicate {
                    Label("Works in a fresh copy of the project", systemImage: "doc.on.doc")
                        .font(.subheadline)
                }
                if showsTargets {
                    LabeledContent("Runs in", value: job.runsIn.joined(separator: ", "))
                }
                if let runsOn {
                    LabeledContent("Runs on", value: runsOn)
                }
            } label: {
                // Open, the full prompt sits right below — the stand-in would only
                // repeat its first line. The schedule's label has no such twin.
                AutomationGroupLabel(title: "Does",
                                     value: setupOpen ? "" : automationFirstLine(job.summary) ?? "")
            }
        }
    }

    /// A reply still being answered is read in its conversation.
    private func openLiveRun() {
        if let rootAt = automationThread(answeredBy: here?.run, in: threads)?.root.at {
            replyOpen = rootAt
        } else {
            liveRunOpen = true
        }
    }

    @ViewBuilder
    private var history: some View {
        // The line at the top says why nothing runs, so the runs it turned away don't.
        let held = job?.copyHold(in: project) != nil
        let all = held ? threads.filter { $0.root.result != automationSkippedForCopy } : threads
        let shown = showAllRuns ? all : Array(all.prefix(Self.historyPreview))
        Section {
            if model.automationHistoryLoading.contains(key), model.automationHistory[key] == nil {
                HStack { Spacer(); ProgressView(); Spacer() }
            } else if all.isEmpty {
                Text("No runs yet. Start one to see what it does.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            } else {
                ForEach(shown) { thread in
                    NavigationLink {
                        AutomationConversationView(project: project, jobId: jobId, rootAt: thread.root.at)
                    } label: {
                        AutomationHistoryRow(thread: thread,
                                             runKind: job?.runKind ?? "",
                                             unread: automationThreadUnread(thread))
                    }
                }
                if all.count > shown.count {
                    Button("Show all \(all.count) runs") {
                        withAnimation { showAllRuns = true }
                    }
                    .font(.subheadline)
                }
            }
        } header: {
            HStack {
                Text("Run history")
                Spacer()
                if let job, job.unread > 0 {
                    Button("Mark read") { model.markAutomationSeen(job) }
                        .font(.caption)
                        .textCase(nil)
                }
                if !all.isEmpty { Text(all.count.formatted()) }
            }
        }
    }
}
