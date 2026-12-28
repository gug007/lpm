import SwiftUI

/// What to run in each new copy — mirrors the desktop modal's run modes.
enum RunMode: String, CaseIterable {
    case none, action, command
}

/// Live progress of a running duplicate batch, shown as a HUD on the projects list.
struct DuplicateProgress {
    let source: String
    var done: Int
    var total: Int
}

/// The duplicate options, mirroring the desktop "Duplicate project" modal: how
/// many copies (1–50), a per-copy display label, an optional sidebar folder to
/// group them under, the three git toggles, and an optional task to run in each
/// copy (an action or a command, plus a text prompt for AI agents, the same for all
/// or one for each). Per-copy run
/// overrides and image attachments are the one desktop feature left out. Giving
/// each copy its own ports isn't kept here: it's the original's, saved when
/// flipped (CopyPortsRow), and so are the scripts copies run (CopyScriptsSection).
struct DuplicateOptions {
    var count: Int = 1
    var labels: [String] = [""]
    // Index-aligned with labels: what each copy is for, links included.
    var abouts: [String] = [""]
    var groupName: String = ""
    var excludeUncommitted: Bool = false
    var pullLatest: Bool = true
    var reinstallDeps: Bool = false
    var runMode: RunMode = .none
    var actionName: String = ""
    var command: String = ""
    var prompt: String = ""
    // "One each": index-aligned with labels, every copy's own task in place of `prompt`.
    var promptEach: Bool = false
    var prompts: [String] = [""]
}

/// The mobile equivalent of the desktop "Duplicate project" modal. Presented as a
/// sheet from a project row; on confirm it hands the chosen options back to the
/// caller, which sends them to the Mac. New copies stream in via the
/// projects-changed push.
struct DuplicateOptionsView: View {
    let project: Project
    let onConfirm: (DuplicateOptions) -> Void
    /// Opened from a composer's "Run in duplicates", whose terminal runs the prompt too.
    private let run: DuplicateRun?
    private var runsHere: Bool { run != nil }

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var options: DuplicateOptions
    @State private var scripts = CopyScriptsDraft()

    init(project: Project, defaults: DuplicateOptions,
         run: DuplicateRun? = nil, again: DuplicateOptions? = nil,
         onConfirm: @escaping (DuplicateOptions) -> Void) {
        self.project = project
        self.onConfirm = onConfirm
        self.run = run
        // count/label/run normally start fresh; the git toggles seed from the
        // desktop's persisted duplicate settings.
        var seed = DuplicateOptions()
        seed.excludeUncommitted = defaults.excludeUncommitted
        seed.reinstallDeps = defaults.reinstallDeps
        seed.pullLatest = defaults.pullLatest
        // From the composer's "Run in N duplicates": the composed prompt and copy
        // count, and the copies run what the composer's terminal does.
        if let run {
            seed.prompt = run.prompt
            seed.count = max(1, min(50, run.copies))
            seed.labels = Array(repeating: "", count: seed.count)
            seed.abouts = Array(repeating: "", count: seed.count)
            seed.prompts = Array(repeating: "", count: seed.count)
            seed.match(run, in: project)
        }
        _options = State(initialValue: again ?? seed)
    }

    private var single: Bool { options.count == 1 }

    private var runnableActions: [Action] { project.copyActions }

    private var runModes: [RunMode] {
        runnableActions.isEmpty ? [.none, .command] : RunMode.allCases
    }

    private var confirmLabel: String {
        // Not only on the copies, and short enough to leave the title whole.
        if runsHere { return "Run" }
        return single ? "Create 1 copy" : "Create \(options.count) copies"
    }

    var body: some View {
        NavigationStack {
            Form {
                if let run {
                    RunPromptSection(words: RunPromptWords(name: project.label, copies: options.count,
                                                           copiesPrompted: options.promptsCopies(of: run, in: project),
                                                           files: run.files.count),
                                     prompt: $options.prompt)
                }
                copiesSection
                if !single {
                    labelsSection
                    folderSection
                }
                runSection
                optionsSection
                CopyScriptsSection(project: project, draft: $scripts)
            }
            .navigationTitle(runsHere ? "Run in duplicates" : "Duplicate \(project.label)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(confirmLabel) {
                        model.saveCopyScripts(project, scripts)
                        onConfirm(options)
                        dismiss()
                    }
                    .fontWeight(.semibold)
                }
            }
            .onAppear { model.loadCopyScripts(project.name) }
            .onChange(of: options.count) { _, n in syncLabels(to: n) }
            .onChange(of: options.runMode) { _, _ in seedActionIfNeeded() }
        }
    }

    private var copiesSection: some View {
        Section {
            Stepper(value: $options.count, in: 1...50) {
                HStack {
                    Text("Copies")
                    Spacer()
                    Text("\(options.count)")
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                }
            }
            if single {
                TextField("Auto-named", text: $options.labels[0])
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                if model.canEditAbout {
                    AboutField(text: $options.abouts[0])
                }
            }
        } header: {
            Text("Copies")
        } footer: {
            if single {
                Text(model.canEditAbout
                     ? "A label to recognize the copy by. Leave blank to name it automatically. The About says what it's for, and its links show as icons beside the name."
                     : "A label to recognize the copy by. Leave blank to name it automatically.")
            }
        }
    }

    private var labelsSection: some View {
        Section {
            ForEach(Array(options.labels.indices), id: \.self) { i in
                VStack(alignment: .leading, spacing: 8) {
                    TextField("Copy \(i + 1) — auto-named", text: $options.labels[i])
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                    if model.canEditAbout, options.abouts.indices.contains(i) {
                        AboutField(text: $options.abouts[i], maxLines: 4)
                            .font(.subheadline)
                    }
                }
            }
        } header: {
            Text("Labels")
        } footer: {
            Text("Leave a field blank to name that copy automatically.")
        }
    }

    private var folderSection: some View {
        Section {
            TextField("Folder name (optional)", text: $options.groupName)
                .autocorrectionDisabled()
        } footer: {
            Text("Group the copies under a sidebar folder. Leave blank to keep them loose.")
        }
    }

    /// The agent the copies start in place of what is picked.
    private var standIn: String? {
        guard let agent = run.flatMap({ options.standIn(for: $0, in: project) }) else { return nil }
        return HandoffAgent.all.first { $0.cli == agent }?.name ?? agent
    }

    private var standInNote: String? {
        guard let standIn else { return nil }
        let action = options.runMode == .action ? runnableActions.first { $0.name == options.actionName } : nil
        return "\(action?.label ?? "This command") can't take a prompt, so \(standIn) starts on \(single ? "the copy" : "each copy") instead. Requires the lpm app open on your Mac."
    }

    private var startsNote: String {
        let place = single ? "in the new copy" : "in each new copy"
        guard let agent = options.agentName(in: project) else { return "Runs \(place)'s terminal once it's ready." }
        return "\(agent) starts \(place) once it's ready."
    }

    private var runSection: some View {
        Section {
            Picker("Run", selection: $options.runMode) {
                ForEach(runModes, id: \.self) { m in
                    Text(runModeLabel(m)).tag(m)
                }
            }
            .pickerStyle(.segmented)

            if options.runMode == .action {
                CopyActionRow(actions: runnableActions, picked: $options.actionName, starts: standIn)
            }
            if options.runMode == .command {
                TextField("Command", text: $options.command, axis: .vertical)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.body, design: .monospaced))
            }
            if options.agentTakesPrompt(in: project), !runsHere {
                CopyTaskFields(options: $options, offersEach: !single && model.canPromptEachCopy)
            }
        } header: {
            Text("Run on each copy")
        } footer: {
            if options.runMode != .none {
                Text(standInNote ?? "\(startsNote) Requires the lpm app open on your Mac.")
            }
        }
    }

    private var optionsSection: some View {
        Section("Options") {
            Toggle("Committed work only", isOn: $options.excludeUncommitted)
            Toggle("Pull latest changes", isOn: $options.pullLatest)
            Toggle("Reinstall dependencies", isOn: $options.reinstallDeps)
            CopyPortsRow(project: project, count: options.count)
        }
    }

    private func runModeLabel(_ m: RunMode) -> String {
        switch m {
        case .none: return "Nothing"
        case .action: return "Action"
        case .command: return "Command"
        }
    }

    private func syncLabels(to n: Int) {
        func sized(_ list: [String]) -> [String] {
            Array(list.prefix(n)) + Array(repeating: "", count: max(0, n - list.count))
        }
        options.labels = sized(options.labels)
        options.abouts = sized(options.abouts)
        options.prompts = sized(options.prompts)
        if n == 1 { options.setPromptEach(false) }
    }

    private func seedActionIfNeeded() {
        if options.runMode == .action, options.actionName.isEmpty {
            options.actionName = runnableActions.first?.name ?? ""
        }
    }
}
