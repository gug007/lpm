import SwiftUI

/// Whether the service editor is creating a new service or editing an existing
/// one. Edit carries the service's YAML key so the sheet can fetch its body.
enum ServiceEditorContext: Identifiable {
    case create
    case edit(key: String)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let key): return "edit:\(key)"
        }
    }

    var isEditing: Bool { if case .edit = self { return true } else { return false } }
    var editingKey: String? { if case .edit(let key) = self { return key } else { return nil } }
}

/// The service editor's in-flight form state (the mobile analogue of the
/// desktop ServiceForm draft).
private struct ServiceDraft: Equatable {
    var name = ""
    var cmd = ""
    var cwd = ""
    var port = ""
    var portConflict = ""    // "" (ask) | "free" | "fail"
    var env: [EnvRow] = []
    var dependsOn: [String] = []
    var restart = false
    var profiles: [String] = []
}

/// Create or edit a project service. Presented as a sheet from ProjectConfigView;
/// on save it hands the built field map to the Mac (see AppModel.saveService),
/// which writes it to the same layer file a desktop edit would.
struct ServiceEditorSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    let project: Project
    let context: ServiceEditorContext

    @State private var draft = ServiceDraft()
    @State private var base = ServiceDraft()
    @State private var discarding = false
    @State private var seeded = false
    @State private var didRequest = false
    @State private var confirmDelete = false
    @State private var pendingToken: Int?
    /// What the save on its way leaves running as it was, said once it has landed.
    @State private var stale: StaleService?
    @State private var offersRestart = false
    @FocusState private var cwdFocused: Bool

    private var editingKey: String? { context.editingKey }
    private var unsaved: UnsavedEdit? {
        guard draft != base else { return nil }
        return UnsavedEdit(name: editingKey, noun: "service", blocked: validationError)
    }
    private var removal: ServiceRemoval {
        model.removal(of: editingKey ?? "", in: model.projects.first { $0.name == project.name } ?? project)
    }

    /// The placeholder adding the folder wrote: a new service is saved over it, so its
    /// name is free to take and nothing can depend on it.
    private var placeholderKey: String? {
        context.isEditing ? nil : project.placeholderService?.name
    }

    // Other services in the project — for the uniqueness check and the
    // "depends on" toggles (a service can't depend on itself).
    private var otherServiceNames: [String] {
        project.allServices.map(\.name).filter { $0 != editingKey && $0 != placeholderKey }
    }

    private var loading: Bool {
        context.isEditing && !seeded && model.serviceBodyError == nil
    }

    /// The port a copy runs this service on, when its own ports moved it off the
    /// one the config writes (and the field holds).
    private var runsOn: Int? {
        guard let key = editingKey,
              let service = project.allServices.first(where: { $0.name == key }),
              service.configPort != nil else { return nil }
        return service.port
    }

    /// Whether the service is set to start again when it crashes; nil on a Mac
    /// that can't do that, which hides the switch. Every service says so or none does.
    private var restartsNow: Bool? {
        guard let key = editingKey else {
            return project.allServices.allSatisfy { $0.restart != nil } ? false : nil
        }
        return project.allServices.first { $0.name == key }?.restart
    }

    /// Without profiles Start runs every service, so there is nothing to pick.
    private var picksProfiles: Bool { model.setsServiceProfiles && !project.profiles.isEmpty }

    private var portValid: Bool {
        let trimmed = draft.port.trimmed
        if trimmed.isEmpty { return true }
        guard let n = Int(trimmed) else { return false }
        return n >= 1 && n <= 65535
    }

    private var portClaim: PortClaim? {
        guard portValid, let port = Int(draft.port.trimmed) else { return nil }
        return PortClaim(port: port, savedPort: Int(base.port) ?? 0,
                         services: project.allServices.filter { otherServiceNames.contains($0.name) },
                         project: project, projects: model.projects)
    }

    private var validationError: String? {
        let name = draft.name.trimmed
        if name.isEmpty { return "Give this service a name." }
        if otherServiceNames.contains(name) { return "Another service already uses that name." }
        if draft.cmd.trimmed.isEmpty { return "Enter a command to start it." }
        if !portValid { return "Enter a port between 1 and 65535." }
        return nil
    }

    private var canSave: Bool {
        validationError == nil && !loading && !model.configMutationInFlight
    }

    var body: some View {
        NavigationStack {
            Group {
                if loading {
                    ProgressView("Loading service…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    form
                }
            }
            .navigationTitle(context.isEditing ? "Edit Service" : "Add Service")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                UnsavedCancel(unsaved: unsaved != nil, busy: model.configMutationInFlight, asking: $discarding) { dismiss() }
                ToolbarItem(placement: .confirmationAction) {
                    if model.configMutationInFlight {
                        ProgressView()
                    } else {
                        Button("Save") { submit() }
                            .fontWeight(.semibold)
                            .disabled(!canSave)
                    }
                }
            }
        }
        .asksToSave(unsaved, busy: model.configMutationInFlight, asking: $discarding, onSwipe: { discarding = true },
                    onDiscard: { dismiss() }, onSave: submit)
        .onAppear(perform: seedIfReady)
        .onChange(of: model.serviceBody == nil) { _, _ in seedIfReady() }
        .onChange(of: model.configMutationDoneToken) { _, token in
            if let pending = pendingToken, token > pending {
                Haptics.success()
                if stale == nil { dismiss() } else { offersRestart = true }
            }
        }
        .alert("Service updated", isPresented: $offersRestart, presenting: stale) { stale in
            if stale.canRestart {
                Button("Restart \(stale.name)") {
                    model.restartService(project.name, service: stale.name)
                    dismiss()
                }
                Button("Not Now", role: .cancel) { dismiss() }
            } else {
                Button("OK", role: .cancel) { dismiss() }
            }
        } message: { stale in
            Text(stale.message)
        }
        .alert("Couldn't save service", isPresented: mutationErrorPresented) {
            Button("OK", role: .cancel) { model.configMutationError = nil }
        } message: {
            Text(model.configMutationError ?? "")
        }
        .alert("Couldn't load service", isPresented: bodyErrorPresented) {
            Button("OK", role: .cancel) { model.serviceBodyError = nil; dismiss() }
        } message: {
            Text(model.serviceBodyError ?? "")
        }
        .confirmationDialog(removal.title, isPresented: $confirmDelete, titleVisibility: .visible) {
            Button(removal.button, role: .destructive) { remove() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(removal.message)
        }
    }

    private var form: some View {
        Form {
            Section {
                TextField("Name", text: $draft.name)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
            } footer: {
                Text("Lowercase letters, digits, and dashes.")
            }

            Section("Command") {
                TextField("npm run dev", text: $draft.cmd, axis: .vertical)
                    .lineLimit(1...4)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.body, design: .monospaced))
            }

            ServicePortSection(port: $draft.port, conflict: $draft.portConflict, claim: portClaim, runsOn: runsOn)
            if picksProfiles {
                StartsWithSection(project: project, picked: $draft.profiles)
            }
            advancedSection

            if context.isEditing { deleteSection }
        }
    }

    @ViewBuilder private var advancedSection: some View {
        Section {
            LabeledContent("Working directory") {
                TextField("Working directory", text: $draft.cwd, prompt: Text("apps/api"))
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.callout, design: .monospaced))
                    .multilineTextAlignment(.trailing)
                    .focused($cwdFocused)
            }
            .contentShape(Rectangle())
            .onTapGesture { cwdFocused = true }
        } header: {
            Text("Advanced")
        }

        if !otherServiceNames.isEmpty {
            Section {
                ForEach(otherServiceNames, id: \.self) { name in
                    Button {
                        toggleDependsOn(name)
                    } label: {
                        HStack {
                            Text(name).foregroundStyle(.primary)
                            Spacer()
                            if draft.dependsOn.contains(name) {
                                Image(systemName: "checkmark").foregroundStyle(.tint)
                            }
                        }
                    }
                }
            } header: {
                Text("Depends on")
            } footer: {
                Text("These services start first and turn on automatically with this one.")
            }
        }

        if restartsNow != nil {
            Section {
                Toggle("Start again if it crashes", isOn: $draft.restart)
            } footer: {
                Text("Tries up to 5 times while lpm is open, waiting longer each time.")
            }
        }

        envSection
    }

    private var envSection: some View {
        Section {
            ForEach($draft.env) { $row in
                HStack(spacing: 8) {
                    // Vertical, as a one-line field joins the lines pasted into it.
                    TextField("KEY", text: $row.key, axis: .vertical)
                        .onChange(of: row.key) { old, new in
                            if let rows = EnvPaste.edited(draft.env, at: row.id, from: old, to: new) { draft.env = rows }
                        }
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .font(.system(.callout, design: .monospaced))
                    Divider()
                    EnvValueCell(project: project.name, name: row.key, value: $row.value)
                }
            }
            .onDelete { draft.env.remove(atOffsets: $0) }
            Button {
                draft.env.append(EnvRow())
            } label: {
                Label("Add variable", systemImage: "plus")
            }
        } header: {
            Text("Environment variables")
        } footer: {
            Text(EnvPaste.hint)
        }
    }

    private var deleteSection: some View {
        Section {
            Button(role: .destructive) {
                Haptics.warning()
                confirmDelete = true
            } label: {
                HStack {
                    Spacer()
                    Text("Delete service")
                    Spacer()
                }
            }
            .disabled(model.configMutationInFlight)
        }
    }

    // MARK: derived

    private var mutationErrorPresented: Binding<Bool> {
        Binding(get: { model.configMutationError != nil },
                set: { if !$0 { model.configMutationError = nil } })
    }

    private var bodyErrorPresented: Binding<Bool> {
        Binding(get: { model.serviceBodyError != nil },
                set: { if !$0 { model.serviceBodyError = nil } })
    }

    private func toggleDependsOn(_ name: String) {
        if draft.dependsOn.contains(name) { draft.dependsOn.removeAll { $0 == name } }
        else { draft.dependsOn.append(name) }
    }

    // MARK: lifecycle

    private func seedIfReady() {
        guard !seeded else { return }
        switch context {
        case .create:
            model.serviceBody = nil
            var fresh = ServiceDraft()
            fresh.profiles = project.runProfile.map { [$0] } ?? []
            draft = fresh
            base = fresh
            seeded = true
        case .edit(let key):
            // Fetch a fresh body; a body left from a previous edit would belong
            // to a different service. The reply lands via the model and re-runs
            // this to seed (mirrors AutomationEditorSheet).
            if !didRequest {
                didRequest = true
                model.loadServiceBody(project: project.name, key: key)
                return
            }
            if let body = model.serviceBody {
                seed(from: body, key: key)
                seeded = true
            }
        }
    }

    private func seed(from body: [String: Any], key: String) {
        var d = ServiceDraft()
        d.name = key
        if let s = body["cmd"] as? String { d.cmd = s }
        if let s = body["cwd"] as? String { d.cwd = s }
        if let n = body["port"] as? Int, n > 0 { d.port = String(n) }
        let conflict = (body["portConflict"] as? String ?? body["port_conflict"] as? String ?? "")
        if conflict == "free" || conflict == "fail" { d.portConflict = conflict }
        if let env = body["env"] as? [String: Any] {
            d.env = env.keys.sorted().map { EnvRow(key: $0, value: String(describing: env[$0] ?? "")) }
        }
        let deps = (body["dependsOn"] as? [Any] ?? body["depends_on"] as? [Any] ?? [])
        d.dependsOn = deps.map { String(describing: $0) }
        d.restart = restartsNow ?? false
        d.profiles = project.profiles.filter { $0.services.contains(key) }.map(\.name)
        draft = d
        base = d
        Task { await model.envSecrets.look(project.name, d.env.map(\.value)) }
    }

    // MARK: build & submit

    private func payload(of draft: ServiceDraft) -> [String: Any] {
        var payload: [String: Any] = ["cmd": draft.cmd.trimmed]
        let cwd = draft.cwd.trimmed
        if !cwd.isEmpty { payload["cwd"] = cwd }
        if let n = Int(draft.port.trimmed), n > 0 { payload["port"] = n }
        if draft.portConflict == "free" || draft.portConflict == "fail" {
            payload["portConflict"] = draft.portConflict
        }
        var env: [String: String] = [:]
        for row in draft.env {
            let k = row.key.trimmed
            if !k.isEmpty { env[k] = row.value }
        }
        if !env.isEmpty { payload["env"] = env }
        let deps = draft.dependsOn.filter { otherServiceNames.contains($0) }
        if !deps.isEmpty { payload["dependsOn"] = deps }
        // Only a moved switch is written: left out, the Mac keeps what the file says.
        if let restartsNow, draft.restart != restartsNow {
            payload["restart"] = draft.restart ? "on-crash" : "never"
        }
        return payload
    }

    private func submit() {
        guard canSave else { return }
        Haptics.tap()
        pendingToken = model.configMutationDoneToken
        let key = draft.name.trimmed
        let payload = payload(of: draft)
        let live = model.projects.first { $0.name == project.name } ?? project
        stale = !model.canRestartServices ? nil : editingKey.flatMap {
            StaleService($0, savedAs: key, before: self.payload(of: base), after: payload, in: live)
        }
        model.saveService(project: project.name, key: key, payload: payload,
                          previousKey: editingKey ?? placeholderKey,
                          profiles: picksProfiles ? draft.profiles : nil)
    }

    private func remove() {
        guard let key = editingKey else { return }
        model.deleteFromConfig(.service, key, in: project)
        dismiss()
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
