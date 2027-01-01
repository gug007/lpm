import SwiftUI

/// Whether the editor is creating a new job or editing an existing one. Create
/// always targets the global layer (like the desktop's "New job"), starting in
/// `project` when opened from one; edit carries the job so the sheet knows its
/// layer, project, and id.
enum AutomationEditorContext: Identifiable {
    case create(project: String? = nil)
    case edit(AutomationJob)
    /// A new one with every setting of this one, from `project`'s page or the
    /// list of them all.
    case duplicate(AutomationJob, project: String? = nil)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let job): return "edit:\(job.key)"
        case .duplicate(let job, _): return "duplicate:\(job.key)"
        }
    }

    var isEditing: Bool { if case .edit = self { return true } else { return false } }

    /// The saved automation the form starts from.
    var saved: AutomationJob? {
        switch self {
        case .create: return nil
        case .edit(let job), .duplicate(let job, _): return job
        }
    }
}

private let CODEX_MAX_MODELS: Set<String> = [
    "gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra",
    "gpt-6.1-sol", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna",
]
private let CODEX_ULTRA_MODELS: Set<String> = [
    "gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra",
    "gpt-6.1-sol", "gpt-6-astra", "gpt-6-sol", "gpt-5.6-sol", "gpt-5.6-terra",
]

let WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
/// The scheduler's floor, and the least room a single run needs in a window
/// (jobs.rs MIN_INTERVAL_SECS).
private let MIN_INTERVAL_SECS = 300

/// Something set on the Mac that a save writes back as it was read. The form can
/// only drop it, so that is the one change to it that counts.
@propertyWrapper
struct Carried<Value>: Equatable {
    var wrappedValue: Value?

    static func == (a: Self, b: Self) -> Bool { (a.wrappedValue == nil) == (b.wrappedValue == nil) }
}

/// The editor's in-flight form state — the mobile analogue of the desktop's
/// JobDraft. The copy options have no control here, so they are carried through
/// a save untouched rather than being dropped from the job.
struct JobEditorDraft: Equatable {
    var label = ""
    var emoji = ""
    var scheduleMode = "time"       // time | interval | manual
    var time = "09:00"
    var days: [String] = []
    /// "On certain days" was picked: with no day ticked that is a choice still to
    /// make, not every day.
    var weekly = false
    // Randomized timing. Each is gated by its own flag so turning one off and
    // back on doesn't lose what was set: `randomWindow` draws the run time from
    // `time`..`untilTime` and spreads `timesPerDay` runs across it, `randomDays`
    // uses only `pickDays` of the selected days each week, and `varyInterval`
    // draws each gap from `intervalValue`..`intervalMaxValue`.
    var randomWindow = false
    var untilTime = "17:00"
    var timesPerDay = 1
    var randomDays = false
    var pickDays = 1
    var intervalValue = 6
    var intervalUnit = "hours"      // minutes | hours | days
    var varyInterval = false
    var intervalMaxValue = 12
    var check = ""
    var verify = ""
    var duplicateMode = "none"      // none | copy | worktree
    var duplicatePullLatest: Bool?
    var duplicateReinstallDeps: Bool?
    var duplicateExcludeUncommitted: Bool?
    var runMode = "prompt"          // prompt | cmd | action
    var action = ""
    var cmd = ""
    var prompt = ""
    var agent = ""                  // "" = the app's default agent
    var model = ""
    var effort = ""
    var access = "full"             // full | read
    var quiet = false               // report only runs that found something (set on the Mac)
    var memory = true               // each run recalls and saves the job's memory (set on the Mac)
    var claudeAccount: String?      // the Claude account its runs use (set on the Mac); nil = the project's
    @Carried var sendTo: Any? = nil // where results go (set on the Mac); nil = lpm alone
    @Carried var onAnswer: Any? = nil // what an answered question runs (set on the Mac)
    var targets: [String] = []      // "runs in"; empty = standalone, unless `everyProject`
    var everyProject = false        // runs in every project, ones added later too
    var machines: [String] = []     // "runs on": hostIds, best first, "any" last; empty = every Mac that has it
    /// A schedule set on the Mac that this editor has no controls for (several
    /// times a day, dates of the month, a one-off date, an interval held to some
    /// hours, a cron line, an event). It is written back exactly as read, never rebuilt
    /// into something it isn't.
    @Carried var keptSchedule: [String: Any]? = nil
    /// The task an agent-launching action is handed, set on the Mac; carried
    /// through a save untouched since this editor has no box for it.
    var actionPrompt = ""
}

/// Whether a YAML schedule uses anything beyond weekdays, one time or window,
/// and a plain interval — the shapes this editor can rebuild faithfully.
private func scheduleNeedsMac(_ schedule: [String: Any]) -> Bool {
    if schedule["cron"] != nil || schedule["on"] != nil { return true }
    if schedule["at"] is [Any] || schedule["shortMonths"] != nil { return true }
    if schedule["every"] != nil {
        return schedule["at"] != nil || schedule["until"] != nil || schedule["days"] != nil
    }
    if schedule["days"] is String { return true }
    if let days = schedule["days"] as? [Any] {
        return days.contains { !WEEKDAYS.contains(String(describing: $0).lowercased()) }
    }
    return false
}

/// The mobile equivalent of the desktop JobEditorModal: create or edit a
/// scheduled automation. Presented as a sheet; on save it hands the built YAML
/// body to the Mac (see AppModel.saveJob), which writes it to the same layer
/// file a desktop edit would.
struct AutomationEditorSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    let context: AutomationEditorContext

    @State private var draft = JobEditorDraft()
    @State private var base = JobEditorDraft()
    @State private var discarding = false
    @State private var seeded = false
    @State private var didRequest = false
    @State private var confirmDelete = false
    @State private var deleteCopies = false
    @State private var pendingToken: Int?

    private var editingJob: AutomationJob? {
        if case .edit(let job) = context { return job } else { return nil }
    }

    private var savedJob: AutomationJob? { context.saved }

    private var source: String { editingJob?.source ?? "global" }
    private var unsaved: UnsavedEdit? {
        guard draft != base else { return nil }
        return UnsavedEdit(name: editingJob.map { $0.label.isEmpty ? $0.id : $0.label }, noun: "automation",
                           blocked: validationError)
    }

    // The one project the automation runs in, whose actions it can run: a project
    // job's own, or the single one picked for it. Mirrors JobEditorModal.runProject.
    private func runProject(_ draft: JobEditorDraft) -> String? {
        if source != "global" { return editingJob?.project }
        return draft.targets.count == 1 ? draft.targets.first : nil
    }

    private var localProjects: [Project] { model.projects.filter { !$0.isRemote } }

    private var facts: AutomationRunFacts {
        let project = runProject(draft)
        return AutomationRunFacts(
            defaultAgent: AutomationRunRules.defaultAgent(
                model.automationDefaultAgent, machines: draft.machines,
                hereId: model.automationMachines.first { $0.here }?.id),
            actions: AutomationRunRules.actions(of: model.projects.first { $0.name == project }),
            needsProject: draft.runMode == "action" && project == nil && !keepsSharedAction)
    }

    // An action the Mac set for several projects stays as it is until the action
    // or the projects change: this editor only offers one project's.
    private var keepsSharedAction: Bool {
        draft.keepsSharedAction(of: base, everyProject: draft.everyProject)
    }

    // A project/repo job is bound to its project, so its scope is read-only.
    private var scopeEditable: Bool { source == "global" }

    private var everyProjectProblem: String? {
        draft.everyProjectProblem(on: savedJob?.eventOn ?? "", tracker: savedJob?.eventTracker ?? "")
    }

    /// The agent its prompt would run with, where it runs, when it isn't there.
    private var missingAgent: String? {
        draft.missingAgent(among: missingAgents, defaultAgent: facts.defaultAgent)
    }

    private var missingAgents: [String] {
        let here = model.automationMachines.first { $0.here }?.id
        return AutomationMachines.listed(draft.machines).allSatisfy { $0 == here } ? model.automationMissingAgents : []
    }

    // Like the desktop, only once there's another computer to name.
    private var showsMachines: Bool {
        let here = model.automationMachines.first { $0.here }?.id
        return model.automationMachines.count > 1
            || AutomationMachines.listed(draft.machines).contains { $0 != here }
    }

    private var loading: Bool {
        savedJob != nil && !seeded && model.jobConfigError == nil
    }

    private var validationError: String? {
        if draft.label.trimmed.isEmpty { return "Give this automation a name." }
        if facts.needsProject { return "Choose the project the action belongs to." }
        if draft.keptSchedule == nil, draft.scheduleMode == "time" {
            if draft.missesDays { return automationPickADay }
            guard let at = parseTimeMinutes(draft.time) else { return "Pick a valid time." }
            if draft.randomWindow {
                guard let until = parseTimeMinutes(draft.untilTime) else {
                    return "Pick a valid time for the end of the window."
                }
                if until <= at { return "The window has to end after it starts." }
                if (until - at) * 60 / max(1, draft.timesPerDay) < MIN_INTERVAL_SECS {
                    return "That's more runs than the window has room for."
                }
            }
            if draft.randomDays, draft.pickDays < 1 { return "Pick at least one day." }
        }
        if draft.keptSchedule == nil, draft.scheduleMode == "interval" {
            if draft.intervalValue < 1 { return "The interval must be at least 1." }
            if draft.varyInterval, draft.intervalMaxValue < draft.intervalValue {
                return "The longest gap has to be at least the shortest."
            }
        }
        return draft.runProblem(facts)
    }

    private var canSave: Bool {
        validationError == nil && !loading && !model.jobMutationInFlight
    }

    var body: some View {
        NavigationStack {
            Group {
                if loading {
                    ProgressView("Loading automation…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    form
                }
            }
            .navigationTitle(context.isEditing ? "Edit Automation" : "New Automation")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                UnsavedCancel(unsaved: unsaved != nil, busy: model.jobMutationInFlight, asking: $discarding) { dismiss() }
                ToolbarItem(placement: .confirmationAction) {
                    if model.jobMutationInFlight {
                        ProgressView()
                    } else {
                        Button("Save") { submit() }
                            .fontWeight(.semibold)
                            .disabled(!canSave)
                    }
                }
            }
        }
        .asksToSave(unsaved, busy: model.jobMutationInFlight, asking: $discarding, onSwipe: { discarding = true },
                    onDiscard: { dismiss() }, onSave: submit)
        .onAppear {
            seedIfReady()
            model.loadAutomations()
            savedJob.map(model.askAutomationMail)
            if model.canLaunchAgents && model.agentLaunch.options == nil { model.agentLaunch.loadOptions() }
        }
        .onChange(of: model.jobConfigBody == nil) { _, _ in seedIfReady() }
        .onChange(of: model.jobMutationDoneToken) { _, token in
            if let pending = pendingToken, token > pending {
                Haptics.success()
                dismiss()
            }
        }
        .alert("Couldn't save automation", isPresented: mutationErrorPresented) {
            Button("OK", role: .cancel) { model.jobMutationError = nil }
        } message: {
            Text(model.jobMutationError ?? "")
        }
        .alert("Couldn't load automation", isPresented: configErrorPresented) {
            Button("OK", role: .cancel) { model.jobConfigError = nil; dismiss() }
        } message: {
            Text(model.jobConfigError ?? "")
        }
        .confirmationDialog("Delete this automation?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { remove() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(automationRemoveNote(source: source))
        }
    }

    private var form: some View {
        Form {
            nameSection
            if showsMachines {
                AutomationMachinesSection(machines: $draft.machines,
                                          choices: model.automationMachines,
                                          names: savedJob?.machines ?? [])
            }
            scopeSection
            runSection
            frequencySection
            advancedSection
            if context.isEditing, source != "repo" { deleteSection }
        }
    }

    // MARK: sections

    private var nameSection: some View {
        Section {
            TextField("Name this automation", text: $draft.label)
            TextField("Emoji (optional)", text: $draft.emoji)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .onChange(of: draft.emoji) { _, v in
                    // A single emoji only, like the desktop's slot.
                    if let first = v.first, v.count > 1 { draft.emoji = String(first) }
                }
        }
    }

    @ViewBuilder private var scopeSection: some View {
        if scopeEditable {
            AutomationScopeSection(targets: $draft.targets, everyProject: $draft.everyProject,
                                   everyProjectProblem: everyProjectProblem, projects: localProjects)
        } else {
            Section("Runs in") { LabeledContent("Runs in", value: scopeReadOnlyLabel) }
        }
    }

    @ViewBuilder private var runSection: some View {
        let facts = facts
        Section {
            Picker("Does", selection: $draft.runMode) {
                Text("AI prompt").tag("prompt")
                Text("Command").tag("cmd")
                Text("Action").tag("action")
            }

            switch draft.runMode {
            case "cmd":
                TextField("npm run refresh-fixtures", text: $draft.cmd, axis: .vertical)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.body, design: .monospaced))
            case "action":
                actionRows(facts)
            default:
                AutomationPromptRows(prompt: $draft.prompt, project: runProject(draft))
                Picker("Agent", selection: $draft.agent) {
                    Text(AutomationRunRules.defaultLabel(facts.defaultAgent)).tag("")
                    ForEach(AutomationRunRules.agents, id: \.id) { agent in
                        Text(missingAgents.contains(agent.id) ? "\(agent.label) · Not installed" : agent.label)
                            .tag(agent.id)
                    }
                }
                TextField("Model (optional)", text: $draft.model)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                if effortAvailable {
                    Picker("Effort", selection: $draft.effort) {
                        ForEach(effortOptions) { o in
                            Text(o.label).tag(o.value)
                        }
                    }
                }
                AutomationAccessRows(access: $draft.access,
                                     ignoredBy: draft.agentIgnoringReadOnly(defaultAgent: facts.defaultAgent))
            }
        } header: {
            Text("Does")
        } footer: {
            if draft.runMode == "prompt" {
                VStack(alignment: .leading, spacing: 6) {
                    if let missingAgent {
                        Text(automationMissingAgentNote(missingAgent, on: model.automationMachines.first { $0.here }?.name))
                            .foregroundStyle(.orange)
                    }
                    Text(AutomationAccessRows.lines)
                }
            }
        }
        .onChange(of: draft.agent) { _, _ in clampEffort() }
        .onChange(of: draft.model) { _, _ in clampEffort() }
    }

    private func actionRows(_ facts: AutomationRunFacts) -> some View {
        let project = runProject(draft)
        let missing = draft.missingAction(in: facts.actions)
        return AutomationActionRows(
            action: $draft.action,
            projectLabel: project.map { name in model.projects.first { $0.name == name }?.label ?? name },
            projects: scopeEditable ? localProjects : [],
            shared: keepsSharedAction,
            actions: facts.actions,
            missing: missing,
            ranIt: missing != nil && base.runMode == "action" && base.action == draft.action && runProject(base) == project
        ) { name in
            draft.targets = [name]
            draft.everyProject = false
        }
    }

    // Only Claude and Codex expose reasoning effort (default agent is Claude).
    private var effortAvailable: Bool {
        draft.agent.isEmpty || draft.agent == "claude" || draft.agent == "codex"
    }

    private struct EffortOption: Identifiable {
        let value: String
        let label: String
        var id: String { value }
    }

    /// The levels the pinned model takes as the Mac's agent lists them, when
    /// the Mac has sent its agents' models and names this one: a model newer
    /// than this app gets its own levels.
    private var macEffortOptions: [EffortOption]? {
        let pinned = draft.model.trimmed.lowercased()
        guard !pinned.isEmpty,
              let listed = model.agentLaunch.options?
                  .first(where: { $0.id == draft.agent })?
                  .models.first(where: { $0.value.lowercased() == pinned }),
              !listed.efforts.isEmpty
        else { return nil }
        return listed.efforts.map { EffortOption(value: $0.value, label: $0.label) }
    }

    /// The levels the picked agent and model actually accept — an unsupported
    /// one fails the run rather than falling back. Every Claude model goes to
    /// Max; Codex needs a supported pinned model for its top two. An unpinned
    /// agent gets only the levels both CLIs share.
    private var effortOptions: [EffortOption] {
        if let mac = macEffortOptions { return mac }
        var opts = [EffortOption(value: "", label: "Default"),
                    EffortOption(value: "low", label: "Low"),
                    EffortOption(value: "medium", label: "Medium"),
                    EffortOption(value: "high", label: "High"),
                    EffortOption(value: "xhigh", label: "Extra High")]
        let model = draft.model.trimmed.lowercased()
        if draft.agent == "claude" || (draft.agent == "codex" && CODEX_MAX_MODELS.contains(model)) {
            opts.append(EffortOption(value: "max", label: "Max"))
        }
        if draft.agent == "codex" && CODEX_ULTRA_MODELS.contains(model) {
            opts.append(EffortOption(value: "ultra", label: "Ultra"))
        }
        return opts
    }

    /// Only after a pick: the job's own effort stands, even one this app doesn't know.
    private func clampEffort() {
        guard unsaved != nil else { return }
        guard effortAvailable else { draft.effort = ""; return }
        if !effortOptions.contains(where: { $0.value == draft.effort }) { draft.effort = "" }
    }

    @ViewBuilder private var frequencySection: some View {
        if draft.keptSchedule != nil {
            Section {
                Text(savedJob.map(automationScheduleText) ?? "Set on your Mac")
                if let savedJob {
                    AutomationMailRows(job: savedJob)
                }
            } header: {
                Text("Frequency")
            } footer: {
                VStack(alignment: .leading, spacing: 4) {
                    Text("This schedule was set on your Mac. Change it there; everything else can be edited here.")
                    AutomationClockNote(draft: draft, job: savedJob, known: model.automationMachines)
                }
            }
        } else {
            editableFrequencySection
        }
    }

    @ViewBuilder private var editableFrequencySection: some View {
        Section {
            Picker("Repeat", selection: repeatBinding) {
                Text("Every day").tag("daily")
                Text("On certain days").tag("days")
                Text("On an interval").tag("interval")
                Text("Manually").tag("manual")
            }

            if draft.scheduleMode == "time" {
                if draft.weekly { AutomationWeekdayRow(days: $draft.days) }
                if dayPool > 1 {
                    Picker("Days", selection: pickDaysBinding) {
                        Text(draft.weekly ? "Every picked day" : "Every day").tag(0)
                        ForEach(1..<dayPool, id: \.self) { n in
                            Text("\(n) random day\(n == 1 ? "" : "s") a week").tag(n)
                        }
                    }
                }
                Toggle("A random time in a window", isOn: $draft.randomWindow)
                DatePicker(draft.randomWindow ? "Between" : "At",
                           selection: timeBinding, displayedComponents: .hourAndMinute)
                if draft.randomWindow {
                    DatePicker("And", selection: untilBinding, displayedComponents: .hourAndMinute)
                    Stepper(value: $draft.timesPerDay, in: 1...48) {
                        HStack {
                            Text("Runs a day")
                            Spacer()
                            Text("\(draft.timesPerDay)").foregroundStyle(.secondary).monospacedDigit()
                        }
                    }
                }
            } else if draft.scheduleMode == "interval" {
                Stepper(value: $draft.intervalValue, in: 1...240) {
                    HStack {
                        Text(draft.varyInterval ? "Between" : "Every")
                        Spacer()
                        Text("\(draft.intervalValue)").foregroundStyle(.secondary).monospacedDigit()
                    }
                }
                .onChange(of: draft.intervalValue) { _, value in
                    draft.intervalMaxValue = max(draft.intervalMaxValue, value)
                }
                Toggle("Vary the gap", isOn: varyIntervalBinding)
                if draft.varyInterval {
                    Stepper(value: $draft.intervalMaxValue, in: draft.intervalValue...480) {
                        HStack {
                            Text("And")
                            Spacer()
                            Text("\(draft.intervalMaxValue)").foregroundStyle(.secondary).monospacedDigit()
                        }
                    }
                }
                Picker("Unit", selection: $draft.intervalUnit) {
                    Text("Minutes").tag("minutes")
                    Text("Hours").tag("hours")
                    Text("Days").tag("days")
                }
                .pickerStyle(.segmented)
            }
        } header: {
            Text("Frequency")
        } footer: {
            VStack(alignment: .leading, spacing: 4) {
                if draft.missesDays, draft.scheduleMode == "time" {
                    Text(automationPickADay).foregroundStyle(.orange)
                } else {
                    Text(scheduleSummary)
                }
                AutomationClockNote(draft: draft, job: savedJob, known: model.automationMachines)
            }
        }
    }

    @ViewBuilder private var advancedSection: some View {
        Section {
            TextField("git fetch && git log HEAD..@{u} --oneline | grep .",
                      text: $draft.check, axis: .vertical)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .font(.system(.callout, design: .monospaced))
        } header: {
            Text("Only when there's work (optional)")
        } footer: {
            Text("A command that decides whether the automation has anything to do — it runs only when this succeeds. Leave blank to run every time.")
        }
        if draft.runMode != "action" {
            Section {
                TextField("npm test", text: $draft.verify, axis: .vertical)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.callout, design: .monospaced))
            } header: {
                Text("Check the work afterwards (optional)")
            } footer: {
                Text("Runs where the automation ran, once the run finishes. If it fails, the run is reported as needing a look instead of done. Leave blank and the run isn't checked.")
            }
        }
    }

    private var deleteSection: some View {
        Section {
            if let job = editingJob, job.duplicate {
                Toggle("Also remove the copies its runs created", isOn: $deleteCopies)
            }
            Button(role: .destructive) {
                Haptics.warning()
                confirmDelete = true
            } label: {
                HStack {
                    Spacer()
                    Text("Delete automation")
                    Spacer()
                }
            }
            .disabled(model.jobMutationInFlight)
        }
    }

    // MARK: bindings & derived

    private var repeatBinding: Binding<String> {
        Binding(
            get: {
                switch draft.scheduleMode {
                case "manual": return "manual"
                case "interval": return "interval"
                default: return draft.weekly ? "days" : "daily"
                }
            },
            set: { next in
                switch next {
                case "manual": draft.scheduleMode = "manual"
                case "interval": draft.scheduleMode = "interval"
                case "daily": draft.scheduleMode = "time"; draft.weekly = false; draft.days = []
                default: draft.scheduleMode = "time"; draft.weekly = true
                }
            }
        )
    }

    private var timeBinding: Binding<Date> { clockBinding(\.time, fallback: 540) }

    private var untilBinding: Binding<Date> { clockBinding(\.untilTime, fallback: 17 * 60) }

    private func clockBinding(_ key: WritableKeyPath<JobEditorDraft, String>,
                              fallback: Int) -> Binding<Date> {
        Binding(
            get: {
                let minutes = parseTimeMinutes(draft[keyPath: key]) ?? fallback
                return Calendar.current.date(bySettingHour: minutes / 60, minute: minutes % 60,
                                             second: 0, of: Date()) ?? Date()
            },
            set: { date in
                let c = Calendar.current.dateComponents([.hour, .minute], from: date)
                draft[keyPath: key] = String(format: "%02d:%02d",
                                             c.hour ?? fallback / 60, c.minute ?? 0)
            }
        )
    }

    /// The days a random pick draws from: the ones selected, or all seven.
    private var dayPool: Int { draft.weekly ? draft.days.count : 7 }

    /// 0 = use every day the job has, which is what no pick at all means.
    private var pickDaysBinding: Binding<Int> {
        Binding(
            get: { draft.randomDays ? min(draft.pickDays, dayPool) : 0 },
            set: { n in
                draft.randomDays = n > 0
                if n > 0 { draft.pickDays = n }
            }
        )
    }

    private var varyIntervalBinding: Binding<Bool> {
        Binding(
            get: { draft.varyInterval },
            set: { on in
                draft.varyInterval = on
                draft.intervalMaxValue = max(draft.intervalMaxValue, draft.intervalValue)
            }
        )
    }

    private var scopeReadOnlyLabel: String {
        if let job = editingJob,
           let project = model.projects.first(where: { $0.name == job.project }) {
            return project.label
        }
        return editingJob?.project ?? ""
    }

    private var scheduleSummary: String {
        switch draft.scheduleMode {
        case "manual": return "Runs only when you start it."
        case "interval":
            let unit: String
            switch draft.intervalUnit {
            case "days": unit = "day"
            case "minutes": unit = "minute"
            default: unit = "hour"
            }
            let plural = { (n: Int) in "\(unit)\(n == 1 ? "" : "s")" }
            guard draft.varyInterval, draft.intervalMaxValue > draft.intervalValue else {
                return "Every \(draft.intervalValue) \(plural(draft.intervalValue))."
            }
            return "Every \(draft.intervalValue)–\(draft.intervalMaxValue) "
                + "\(plural(draft.intervalMaxValue)). The gap is picked fresh after every run."
        default:
            let days = summaryDayPhrase
            let time = draft.randomWindow
                ? "between \(draft.time) and \(draft.untilTime)"
                : "at \(draft.time)"
            let sentence: String
            if draft.randomWindow, draft.timesPerDay > 1 {
                sentence = "\(draft.timesPerDay) times \(days == "every day" ? "a day" : "on \(days)") \(time)"
            } else {
                sentence = days.prefix(1).uppercased() + days.dropFirst() + " " + time
            }
            let note = draft.randomWindow
                ? " The time inside the window is picked for you and changes each day."
                : " It starts within a few minutes of that time, so automations set to the same hour don't all begin at once."
            return sentence + "." + note
        }
    }

    /// Which days the summary says it runs on: "every day", "Mon, Thu", or the
    /// weekly draw when the job only uses some of them.
    private var summaryDayPhrase: String {
        let selected = WEEKDAYS.filter { draft.days.contains($0) }
        guard draft.randomDays, draft.pickDays < dayPool else {
            if selected.isEmpty || selected.count == 7 { return "every day" }
            return selected.map { $0.prefix(1).uppercased() + $0.dropFirst() }
                .joined(separator: ", ")
        }
        let s = draft.pickDays == 1 ? "" : "s"
        let noun: String
        if Set(selected) == ["mon", "tue", "wed", "thu", "fri"] {
            noun = "weekday\(s)"
        } else if Set(selected) == ["sat", "sun"] {
            noun = "weekend day\(s)"
        } else {
            noun = "day\(s)"
        }
        return "\(draft.pickDays) random \(noun) a week"
    }

    private var mutationErrorPresented: Binding<Bool> {
        Binding(get: { model.jobMutationError != nil },
                set: { if !$0 { model.jobMutationError = nil } })
    }

    private var configErrorPresented: Binding<Bool> {
        Binding(get: { model.jobConfigError != nil },
                set: { if !$0 { model.jobConfigError = nil } })
    }

    // MARK: lifecycle

    private func seedIfReady() {
        guard !seeded else { return }
        switch context {
        case .create(let project):
            if let project { draft.targets = [project] }
            // A new automation runs on this Mac until others are picked.
            if let here = model.automationMachines.first(where: { $0.here }) {
                draft.machines = [here.id]
            }
            model.jobConfigBody = nil
            base = draft
            seeded = true
        case .edit(let job), .duplicate(let job, _):
            // Always fetch a fresh body — a body left over from a previous edit
            // would belong to a different job. loadJobConfig clears it and requests;
            // the reply lands via onJobConfig and re-runs this to seed.
            if !didRequest {
                didRequest = true
                model.loadJobConfig(project: job.project, jobId: job.id, source: job.source)
                return
            }
            if let body = model.jobConfigBody {
                seed(from: body)
                seeded = true
            }
        }
    }

    private func seed(from body: [String: Any]) {
        var d = JobEditorDraft()
        if let s = body["label"] as? String { d.label = s }
        if let s = body["emoji"] as? String { d.emoji = s }
        if (body["duplicate"] as? Bool) == true {
            d.duplicateMode = "copy"
        } else if let options = body["duplicate"] as? [String: Any] {
            d.duplicateMode = (options["mode"] as? String) == "worktree" ? "worktree" : "copy"
            d.duplicatePullLatest = options["pullLatest"] as? Bool
            d.duplicateReinstallDeps = options["reinstallDeps"] as? Bool
            d.duplicateExcludeUncommitted = options["excludeUncommitted"] as? Bool
        }

        if let schedule = body["schedule"] as? [String: Any], scheduleNeedsMac(schedule) {
            d.keptSchedule = schedule
        } else if let schedule = body["schedule"] as? [String: Any] {
            if (schedule["manual"] as? Bool) == true {
                d.scheduleMode = "manual"
            } else if let every = schedule["every"] {
                d.scheduleMode = "interval"
                let (value, unit, maxValue) = parseEvery(every)
                d.intervalValue = value
                d.intervalUnit = unit
                if let maxValue, maxValue > value {
                    d.varyInterval = true
                    d.intervalMaxValue = maxValue
                }
            } else {
                d.scheduleMode = "time"
                d.weekly = schedule["days"] != nil
                if let at = (schedule["at"] as? String)?.trimmed, !at.isEmpty { d.time = at }
                if let days = schedule["days"] as? [Any] {
                    let set = Set(days.map { String(describing: $0).lowercased() })
                    d.days = WEEKDAYS.filter { set.contains($0) }
                }
                if let until = (schedule["until"] as? String)?.trimmed, !until.isEmpty {
                    d.randomWindow = true
                    d.untilTime = until
                    if let times = schedule["times"] as? Int, times > 1 { d.timesPerDay = times }
                }
                if let pick = schedule["pickDays"] as? Int, pick >= 1 {
                    d.randomDays = true
                    d.pickDays = pick
                }
            }
        }

        if let run = body["run"] as? [String: Any] {
            if let action = (run["action"] as? String)?.trimmed, !action.isEmpty {
                d.runMode = "action"
                d.action = action
                d.actionPrompt = (run["prompt"] as? String)?.trimmed ?? ""
            } else if let cmd = (run["cmd"] as? String)?.trimmed, !cmd.isEmpty {
                d.runMode = "cmd"
                d.cmd = cmd
            } else if let prompt = run["prompt"] as? String {
                d.runMode = "prompt"
                d.prompt = prompt
                d.agent = (run["agent"] as? String ?? "").lowercased()
                d.model = run["model"] as? String ?? ""
                d.effort = (run["effort"] as? String ?? "").lowercased()
                if (run["access"] as? String)?.lowercased() == "read" { d.access = "read" }
                d.quiet = run["quiet"] as? Bool ?? false
                d.memory = run["memory"] as? Bool ?? false
                d.claudeAccount = run["claudeAccount"] as? String
            }
        }

        if let check = body["check"] as? String { d.check = check }
        if let verify = body["verify"] as? String { d.verify = verify }
        d.sendTo = body["sendTo"]
        d.onAnswer = body["onAnswer"]
        d.machines = AutomationMachines.read(body["machines"])
        // Only the shared layer carries `projects`: its absence there means every
        // project, while any other job runs in the one whose config declares it.
        if let job = savedJob, job.source != "global" {
            d.targets = [job.project]
        } else if let projects = body["projects"] as? [Any] {
            d.targets = projects.map { String(describing: $0) }
        } else {
            d.everyProject = true
        }
        if case .duplicate(let job, _) = context {
            d.label = automationCopyName(d.label.trimmed.isEmpty ? job.displayName : d.label.trimmed,
                                         taken: model.automations.map(\.displayName))
        }
        draft = d
        base = d
    }

    // MARK: build & submit

    /// A plain copy with default options stays `duplicate: true`, the form every
    /// build can read; the mapping is written only once an option departs from
    /// its default.
    private func buildDuplicate() -> Any? {
        if draft.duplicateMode == "none" { return nil }
        var options: [String: Any] = [:]
        if draft.duplicateMode == "worktree" {
            options["mode"] = "worktree"
        } else {
            if let v = draft.duplicatePullLatest { options["pullLatest"] = v }
            if let v = draft.duplicateExcludeUncommitted { options["excludeUncommitted"] = v }
        }
        if let v = draft.duplicateReinstallDeps { options["reinstallDeps"] = v }
        return options.isEmpty ? true : options
    }

    private func buildJob() -> [String: Any] {
        var payload: [String: Any] = ["label": draft.label.trimmed]
        let emoji = draft.emoji.trimmed
        if !emoji.isEmpty { payload["emoji"] = emoji }
        payload["schedule"] = buildSchedule()
        let check = draft.check.trimmed
        if !check.isEmpty { payload["check"] = check }
        // Must be written back on every save: the Mac replaces the job's whole
        // mapping, so a key this editor omits is a key the job loses.
        let verify = draft.verify.trimmed
        if !verify.isEmpty, draft.runMode != "action" { payload["verify"] = verify }
        if let duplicate = buildDuplicate() { payload["duplicate"] = duplicate }
        payload["run"] = buildRun()
        if let sendTo = draft.sendTo { payload["sendTo"] = sendTo }
        if let onAnswer = draft.onAnswer { payload["onAnswer"] = onAnswer }
        if !draft.machines.isEmpty { payload["machines"] = draft.machines }
        // The "runs in" list lives only on global-layer jobs; a project/repo job
        // is bound to its file. Leaving `projects` out means every project.
        if source == "global", !draft.everyProject { payload["projects"] = draft.targets }
        return payload
    }

    private func buildSchedule() -> [String: Any] {
        if let kept = draft.keptSchedule { return kept }
        switch draft.scheduleMode {
        case "manual": return ["manual": true]
        case "interval":
            let suffix: String
            switch draft.intervalUnit {
            case "days": suffix = "d"
            case "minutes": suffix = "m"
            default: suffix = "h"
            }
            guard draft.varyInterval, draft.intervalMaxValue > draft.intervalValue else {
                return ["every": "\(draft.intervalValue)\(suffix)"]
            }
            return ["every": "\(draft.intervalValue)-\(draft.intervalMaxValue)\(suffix)"]
        default:
            var block: [String: Any] = ["at": draft.time]
            if draft.randomWindow {
                block["until"] = draft.untilTime
                if draft.timesPerDay > 1 { block["times"] = draft.timesPerDay }
            }
            let ordered = draft.weekly ? WEEKDAYS.filter { draft.days.contains($0) } : []
            if !ordered.isEmpty, ordered.count < 7 { block["days"] = ordered }
            // Picking every day it has is what using all of them already means,
            // so nothing random is written down for it. A pick left wider than
            // the days still selected clamps the same way, since the control
            // disappears once a single day is left.
            if draft.randomDays, draft.pickDays >= 1, draft.pickDays < dayPool {
                block["pickDays"] = draft.pickDays
            }
            return block
        }
    }

    private func buildRun() -> [String: Any] {
        switch draft.runMode {
        case "action":
            var block: [String: Any] = ["action": draft.action.trimmed]
            if !draft.actionPrompt.isEmpty { block["prompt"] = draft.actionPrompt }
            return block
        case "cmd": return ["cmd": draft.cmd.trimmed]
        default:
            var block: [String: Any] = ["prompt": draft.prompt.trimmed]
            let agent = draft.agent.trimmed
            if !agent.isEmpty { block["agent"] = agent }
            let m = draft.model.trimmed
            if !m.isEmpty { block["model"] = m }
            let e = draft.effort.trimmed
            if !e.isEmpty { block["effort"] = e }
            if draft.access == "read" { block["access"] = "read" }
            if draft.quiet { block["quiet"] = true }
            if draft.memory { block["memory"] = true }
            if let account = draft.claudeAccount, agent.isEmpty || agent == "claude" {
                block["claudeAccount"] = account
            }
            return block
        }
    }

    private func submit() {
        guard canSave else { return }
        Haptics.tap()
        pendingToken = model.jobMutationDoneToken
        let job = buildJob()
        if let editing = editingJob {
            model.saveJob(id: editing.id, source: source, project: editing.project, job: job)
        } else {
            // New jobs live in the global layer and need a fresh id that doesn't
            // shadow any existing job's saved history (mirrors the desktop's
            // uniqueKey over slugify(label)).
            let id = uniqueJobId(from: draft.label, taken: Set(model.automations.map(\.id)))
            model.createAutomation(id: id, job: job)
        }
    }

    private func remove() {
        guard let job = editingJob else { return }
        pendingToken = model.jobMutationDoneToken
        model.deleteJob(id: job.id, source: source, project: job.project, deleteCopies: deleteCopies)
    }
}

/// A URL-safe slug for `label`, uniquified against `taken` — the id a new job's
/// `jobs.<id>` mapping is written under.
private func uniqueJobId(from label: String, taken: Set<String>) -> String {
    let slug = label.lowercased().map { c -> Character in
        c.isLetter || c.isNumber ? c : "-"
    }
    var base = String(slug).split(separator: "-").joined(separator: "-")
    if base.isEmpty { base = "job" }
    if !taken.contains(base) { return base }
    var n = 2
    while taken.contains("\(base)-\(n)") { n += 1 }
    return "\(base)-\(n)"
}

private func parseTimeMinutes(_ time: String) -> Int? {
    let parts = time.split(separator: ":")
    guard parts.count == 2, let h = Int(parts[0]), let m = Int(parts[1]),
          h >= 0, h <= 23, m >= 0, m <= 59 else { return nil }
    return h * 60 + m
}

// `every` is a string like "6h"/"2d" or a bare number read as hours, or a band
// ("4h-8h", "4-8h") whose ends may share one unit written on the far side.
private func parseEvery(_ every: Any) -> (Int, String, Int?) {
    if let n = every as? Int { return (max(1, n), "hours", nil) }
    if let n = every as? Double { return (max(1, Int(n)), "hours", nil) }
    let s = String(describing: every).trimmingCharacters(in: .whitespaces).lowercased()
    let ends = s.split(separator: "-", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
    guard let first = ends.first, !first.isEmpty else { return (6, "hours", nil) }
    let unit = unitSuffix(ends.count == 2 ? ends[1] : first)
    guard let value = parseCount(first) else { return (6, "hours", nil) }
    guard ends.count == 2, let maxValue = parseCount(ends[1]) else { return (value, unit, nil) }
    return (value, unit, max(value, maxValue))
}

private func unitSuffix(_ s: String) -> String {
    if s.hasSuffix("d") { return "days" }
    if s.hasSuffix("m") { return "minutes" }
    return "hours"
}

private func parseCount(_ s: String) -> Int? {
    let digits = s.hasSuffix("d") || s.hasSuffix("h") || s.hasSuffix("m") ? String(s.dropLast()) : s
    guard let n = Int(digits.trimmingCharacters(in: .whitespaces)) else { return nil }
    return max(1, n)
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
