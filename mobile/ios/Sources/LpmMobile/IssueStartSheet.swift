import SwiftUI

/// "Start on #431": an agent on the issue, in a new worktree on the issue's own
/// branch (its pull request closes the issue) or in the project's checkout. The
/// issue's title and text are the first prompt, to edit before it starts.
struct IssueStartSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: Project
    let issue: RepoIssue

    @State private var pick = NewTabPick.load()
    @State private var place = IssueStartPlace.worktree
    @State private var closesIssue = true
    @State private var from: GitBranch?
    @State private var prompt = ""
    @State private var reading = true
    @State private var readError: String?
    @State private var starting = false
    @State private var startError: String?

    private var agents: [AgentOption]? { model.agentLaunch.options }
    private var agent: AgentOption? { agents?.first { $0.id == pick.agent } }
    private var chosenModel: AgentModelOption? { agent?.models.first { $0.value == pick.model } }
    private var task: String { prompt.trimmingCharacters(in: .whitespacesAndNewlines) }
    /// Nil until the Mac lists the project's branches.
    private var start: WorktreeStart? {
        guard let git = model.git.snapshots[project.name],
              let branches = model.git.branches[project.name] else { return nil }
        return WorktreeStart(git, branches: branches)
    }
    private var picksStart: Bool { place == .worktree && model.gitExtras.canPickStart }
    private var canStart: Bool {
        agent != nil && !task.isEmpty && !reading && !starting && model.link.isReady
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        Label {
                            Text(issue.title).font(.headline)
                        } icon: {
                            Image(systemName: "smallcircle.filled.circle").foregroundStyle(.green)
                        }
                        if !issue.byline.isEmpty {
                            Text(issue.byline)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 2)
                }
                agentSection
                placeSection
                promptSection
                if let startError {
                    Section {
                        Text(startError).foregroundStyle(.red)
                    }
                }
            }
            .safeAreaInset(edge: .bottom) { startButton }
            .navigationTitle("Start on #\(issue.number)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            .onChange(of: agents) { _, _ in fitPick() }
        }
        .presentationDetents([.large])
        .interactiveDismissDisabled(starting)
        // On the stack, not its first page: coming back from Start from would run it again
        // and put the issue's text over the edited prompt.
        .task {
            fitPick()
            model.agentLaunch.loadOptions()
            if model.gitExtras.canPickStart {
                model.git.load(project.name)
                model.git.loadBranches(project.name)
            }
            await readIssue()
        }
    }

    @ViewBuilder private var agentSection: some View {
        Section {
            if let agents, !agents.isEmpty {
                Picker("Agent", selection: Binding(
                    get: { pick.agent },
                    set: { id in
                        if let next = agents.first(where: { $0.id == id }) {
                            pick = NewTabPick(agent: id).choosing(model: "", effort: "", in: next)
                        }
                    }
                )) {
                    ForEach(agents) { Text($0.label).tag($0.id) }
                }
                .pickerStyle(.menu)
                if let agent, !agent.models.isEmpty {
                    Picker("Model", selection: Binding(
                        get: { pick.model },
                        set: { pick = pick.choosing(model: $0, effort: pick.effort, in: agent) }
                    )) {
                        ForEach(agent.models) { Text($0.label).tag($0.value) }
                    }
                    .pickerStyle(.menu)
                }
                if let chosenModel, chosenModel.efforts.count > 1 {
                    Picker("Effort", selection: $pick.effort) {
                        ForEach(chosenModel.efforts) { Text($0.label).tag($0.value) }
                    }
                    .pickerStyle(.menu)
                }
            } else if agents == nil {
                ProgressView()
            } else {
                Text("No agents to start on \(model.link.macLabel).")
                    .foregroundStyle(.secondary)
            }
        } header: {
            SectionTitle(text: "Agent")
        }
    }

    private var placeSection: some View {
        Section {
            Picker("Where", selection: $place) {
                ForEach(IssueStartPlace.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.menu)
            if place == .worktree {
                if picksStart { startRow }
                if !issue.branch.isEmpty {
                    LabeledContent("Branch") {
                        Text(issue.branch)
                            .font(.subheadline.monospaced())
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                }
                Toggle("Close #\(issue.number) when the PR merges", isOn: $closesIssue)
            }
        } footer: {
            if picksStart, let line = start?.line(from: from) {
                VStack(alignment: .leading, spacing: 6) {
                    line.shown
                    if let latest = line.latest {
                        Button("Start from \(latest.id)") { from = latest }
                            .font(.footnote.weight(.medium))
                    }
                }
            }
        }
    }

    private var startRow: some View {
        NavigationLink {
            if let start { StartFromList(start: start, from: $from) }
        } label: {
            LabeledContent("Start from") {
                Text(from?.id ?? start?.branch ?? "…")
                    .font(.subheadline.monospaced())
                    .lineLimit(1)
                    .truncationMode(.middle)
            }
        }
        .disabled(start?.choices.isEmpty ?? true)
    }

    private var promptSection: some View {
        Section {
            if reading {
                ProgressView()
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                TextField("First prompt", text: $prompt, axis: .vertical)
                    .lineLimit(4...14)
            }
        } header: {
            SectionTitle(text: "First prompt")
        } footer: {
            Text(readError.map { "Couldn't read the issue: \($0)" }
                ?? "The issue's title and text become the agent's first prompt. You can edit it before it starts.")
        }
    }

    private var startButton: some View {
        Button(action: startAgent) {
            Group {
                if starting {
                    HStack(spacing: 8) {
                        ProgressView()
                        Text("Starting…")
                    }
                } else {
                    Label("Start", systemImage: "play.fill")
                }
            }
            .font(.headline)
            .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.borderedProminent)
        .disabled(!canStart)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
    }

    /// The pick follows what the Mac offers: the last one where it still can,
    /// else its first agent on that agent's defaults.
    private func fitPick() {
        guard let agents, let first = agents.first else { return }
        let resolved = pick.resolved(in: agents)
        pick = resolved.agent.isEmpty ? NewTabPick(agent: first.id).choosing(model: "", effort: "", in: first) : resolved
    }

    private func readIssue() async {
        do {
            prompt = try await model.gitExtras.issueText(project.name, number: issue.number).prompt
        } catch {
            readError = error.localizedDescription
            prompt = "Work on issue #\(issue.number): \(issue.title)"
        }
        reading = false
    }

    private func startAgent() {
        pick.save()
        let request = IssueStartRequest(
            project: project.name, issue: issue,
            launch: AgentLaunch(agent: pick.agent, model: pick.model, effort: pick.effort, prompt: task),
            place: place, closesIssue: closesIssue, from: picksStart ? from : nil)
        starting = true
        startError = nil
        Haptics.tap()
        Task {
            do {
                let started = try await model.gitExtras.startFromIssue(request)
                Haptics.success()
                dismiss()
                model.pendingNotificationTarget = NotificationOpenTarget(
                    serverId: model.activeRecord?.serverId, project: started, terminal: nil)
            } catch {
                startError = error.localizedDescription
                starting = false
            }
        }
    }
}
