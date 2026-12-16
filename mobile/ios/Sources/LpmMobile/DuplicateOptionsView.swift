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
/// copy (an action or a command, plus a text prompt for AI agents). Per-copy run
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
}

/// The mobile equivalent of the desktop "Duplicate project" modal. Presented as a
/// sheet from a project row; on confirm it hands the chosen options back to the
/// caller, which sends them to the Mac. New copies stream in via the
/// projects-changed push.
struct DuplicateOptionsView: View {
    let project: Project
    let onConfirm: (DuplicateOptions) -> Void

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var options: DuplicateOptions
    @State private var scripts = CopyScriptsDraft()

    init(project: Project, defaults: DuplicateOptions,
         seedPrompt: String? = nil, seedCount: Int? = nil,
         onConfirm: @escaping (DuplicateOptions) -> Void) {
        self.project = project
        self.onConfirm = onConfirm
        // count/label/run normally start fresh; the git toggles seed from the
        // desktop's persisted duplicate settings.
        var seed = DuplicateOptions()
        seed.excludeUncommitted = defaults.excludeUncommitted
        seed.reinstallDeps = defaults.reinstallDeps
        seed.pullLatest = defaults.pullLatest
        // From the composer's "Run in N duplicates": pre-seed the composed prompt
        // and copy count, and pick a run mode that carries the prompt into each copy
        // (an action if the project has one, else a command the user fills in).
        if let seedPrompt {
            seed.prompt = seedPrompt
            if let seedCount {
                seed.count = max(1, min(50, seedCount))
                seed.labels = Array(repeating: "", count: seed.count)
                seed.abouts = Array(repeating: "", count: seed.count)
            }
            let actions = project.actions.flatMap { $0.runnableLeaves }.filter { $0.app == nil }
            if let first = actions.first {
                seed.runMode = .action
                seed.actionName = first.name
            } else {
                seed.runMode = .command
            }
        }
        _options = State(initialValue: seed)
    }

    private var single: Bool { options.count == 1 }

    private var runnableActions: [Action] { project.actions.flatMap { $0.runnableLeaves }.filter { $0.app == nil } }

    private var runModes: [RunMode] {
        runnableActions.isEmpty ? [.none, .command] : RunMode.allCases
    }

    private var confirmLabel: String {
        if options.runMode != .none {
            return single ? "Run on the copy" : "Run on \(options.count) copies"
        }
        return single ? "Create 1 copy" : "Create \(options.count) copies"
    }

    var body: some View {
        NavigationStack {
            Form {
                copiesSection
                if !single {
                    labelsSection
                    folderSection
                }
                runSection
                optionsSection
                CopyScriptsSection(project: project, draft: $scripts)
            }
            .navigationTitle("Duplicate \(project.label)")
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

    private var runSection: some View {
        Section {
            Picker("Run", selection: $options.runMode) {
                ForEach(runModes, id: \.self) { m in
                    Text(runModeLabel(m)).tag(m)
                }
            }
            .pickerStyle(.segmented)

            if options.runMode == .action {
                Picker("Action", selection: $options.actionName) {
                    ForEach(runnableActions) { a in
                        Text(a.emoji.isEmpty ? a.label : "\(a.emoji) \(a.label)").tag(a.name)
                    }
                }
            }
            if options.runMode == .command {
                TextField("Command", text: $options.command, axis: .vertical)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.body, design: .monospaced))
            }
            if options.runMode != .none {
                TextField("Prompt for an AI agent (optional)", text: $options.prompt, axis: .vertical)
                    .lineLimit(1...4)
            }
        } header: {
            Text("Run on each copy")
        } footer: {
            if options.runMode != .none {
                Text("Runs in each new copy's terminal once it's ready. The prompt is sent only if the command starts an AI agent. Requires the lpm app open on your Mac.")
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
    }

    private func seedActionIfNeeded() {
        if options.runMode == .action, options.actionName.isEmpty {
            options.actionName = runnableActions.first?.name ?? ""
        }
    }
}
