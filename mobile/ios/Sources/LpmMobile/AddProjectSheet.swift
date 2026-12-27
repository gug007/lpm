import SwiftUI

/// The three ways to add a project, mirroring the desktop's add flows.
private enum AddProjectMode: String, CaseIterable, Identifiable {
    case local, clone, ssh
    var id: String { rawValue }

    var segmentLabel: String {
        switch self {
        case .local: return "Local"
        case .clone: return "Clone"
        case .ssh: return "SSH"
        }
    }

    var createLabel: String {
        switch self {
        case .local: return "Create"
        case .clone: return "Clone"
        case .ssh: return "Add"
        }
    }
}

/// The in-flight state for all three modes. Each mode reads only the fields it
/// needs; keeping them in one struct means switching modes preserves what was
/// typed. `nameEdited` latches once the user types their own name so the
/// auto-derived name stops overwriting it.
private struct AddProjectDraft {
    var localRoot = ""

    var cloneUrl = ""
    var cloneParent = ""
    // The folders in cloneParent when it was picked, to tell a taken name.
    var cloneSiblings: [String] = []
    var branch = ""

    var hostPick = ""               // "" = nothing picked; MANUAL_PICK = manual entry
    var host = ""
    var user = ""
    var port = "22"
    var identityFile = ""
    var remoteDir = ""

    var name = ""
    var nameEdited = false
}

/// The mobile equivalent of the desktop add-project flows: point lpm at a local
/// folder, clone a repository, or connect to a remote host over SSH. Presented as
/// a sheet; each mode settles through the shared config-mutation cluster, so the
/// Create button spins while the Mac works and the sheet dismisses on success.
struct AddProjectSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    private static let manualHostPick = "__manual__"

    @State private var mode: AddProjectMode = .local
    @State private var draft = AddProjectDraft()
    @State private var pendingToken: Int?
    @FocusState private var cloneUrlFocused: Bool
    @FocusState private var nameFocused: Bool

    private var validationError: String? {
        switch mode {
        case .local:
            if draft.localRoot.trimmed.isEmpty { return "Choose a folder on your Mac." }
        case .clone:
            if draft.cloneUrl.trimmed.isEmpty { return "Enter a repository address." }
            if !CloneInput(draft.cloneUrl).isRepository { return CloneInput.notARepository }
            if draft.cloneParent.trimmed.isEmpty { return "Choose where to put it." }
        case .ssh:
            if draft.host.trimmed.isEmpty { return "Enter a host to connect to." }
            if draft.user.trimmed.isEmpty { return "Enter a user to connect as." }
        }
        if ProjectNames.slugify(draft.name).isEmpty { return "Give this project a name." }
        return nil
    }

    /// Said once the address has been left, not while it's typed.
    private var notARepository: Bool {
        !cloneUrlFocused && !draft.cloneUrl.trimmed.isEmpty && !CloneInput(draft.cloneUrl).isRepository
    }

    private var canCreate: Bool {
        validationError == nil && !model.configMutationInFlight
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Add", selection: $mode) {
                        ForEach(AddProjectMode.allCases) { m in
                            Text(m.segmentLabel).tag(m)
                        }
                    }
                    .pickerStyle(.segmented)
                }

                switch mode {
                case .local: localSection
                case .clone: cloneSection
                case .ssh: sshSection
                }

                nameSection
            }
            .navigationTitle("Add Project")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if model.configMutationInFlight {
                        ProgressView()
                    } else {
                        Button(mode.createLabel) { submit() }
                            .fontWeight(.semibold)
                            .disabled(!canCreate)
                    }
                }
            }
        }
        .interactiveDismissDisabled(model.configMutationInFlight)
        .onChange(of: mode) { _, _ in rederiveName() }
        .onChange(of: model.configMutationDoneToken) { _, token in
            if let pending = pendingToken, token > pending {
                Haptics.success()
                dismiss()
            }
        }
        .alert("Couldn't add project", isPresented: mutationErrorPresented) {
            Button("OK", role: .cancel) { model.configMutationError = nil }
        } message: {
            Text(ProjectNames.problem(model.configMutationError ?? "", name: ProjectNames.slugify(draft.name)))
        }
        .task(id: mode) {
            if mode == .ssh { model.loadSshHosts() }
        }
    }

    // MARK: sections

    @ViewBuilder private var localSection: some View {
        Section {
            NavigationLink {
                DirBrowserView(title: "Project folder") { path in
                    draft.localRoot = path
                    rederiveName()
                }
            } label: {
                folderRow(label: "Folder on your Mac", value: draft.localRoot)
            }
        } footer: {
            Text("Point lpm at a folder on your Mac — an existing project to pick up where you left off, or a new folder to start something fresh.")
        }
    }

    @ViewBuilder private var cloneSection: some View {
        Section {
            TextField("Repository address", text: $draft.cloneUrl)
                .keyboardType(.URL)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($cloneUrlFocused)
                .onChange(of: draft.cloneUrl) { old, new in
                    if pastedText(from: old, to: new) != nil { tidyCloneUrl() }
                    rederiveName()
                }
                .onChange(of: cloneUrlFocused) { _, focused in if !focused { tidyCloneUrl() } }
            NavigationLink {
                DirBrowserView(title: "Clone into") { path in
                    draft.cloneParent = path
                    draft.cloneSiblings = model.dirListing?.dirs ?? []
                }
            } label: {
                folderRow(label: "Clone into", value: draft.cloneParent)
            }
            TextField("Branch (optional)", text: $draft.branch)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
        } footer: {
            if notARepository {
                Text(CloneInput.notARepository).foregroundStyle(.orange)
            } else {
                Text("A URL, owner/repo or a whole git clone command. Downloads a copy of the repository onto your Mac. A large repository can take a little while.")
            }
        }
    }

    @ViewBuilder private var sshSection: some View {
        if sshHostsLoading {
            Section {
                HStack {
                    ProgressView()
                    Text("Looking for saved hosts…").foregroundStyle(.secondary)
                }
            }
        }

        if !model.sshHosts.isEmpty {
            Section {
                Picker("Connect to host", selection: $draft.hostPick) {
                    Text("Select…").tag("")
                    ForEach(model.sshHosts) { h in
                        Text(hostPickLabel(h)).tag(h.name)
                    }
                    Text("Enter manually").tag(Self.manualHostPick)
                }
                .onChange(of: draft.hostPick) { _, pick in applyHostPick(pick) }
            } footer: {
                Text("Pick a saved host to fill in its details, or enter a new one.")
            }
        }

        if sshFieldsVisible {
            Section {
                TextField("Host", text: $draft.host)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .onChange(of: draft.host) { _, _ in
                        detachHostPickIfEdited()
                        rederiveName()
                    }
                TextField("User", text: $draft.user)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .onChange(of: draft.user) { _, _ in rederiveName() }
                TextField("Port", text: $draft.port)
                    .keyboardType(.numberPad)
            } header: {
                Text("Connection")
            } footer: {
                Text("Opens one folder on a server as a project. Its terminals, services, and actions run over SSH, and nothing is installed on the server. Keeping several projects on this server? Set it up as a Linux host in lpm on your Mac instead.")
            }

            Section {
                TextField("Identity file (optional)", text: $draft.identityFile)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                TextField("Project folder on the server (optional)", text: $draft.remoteDir)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .onChange(of: draft.remoteDir) { _, _ in rederiveName() }
            } footer: {
                Text("Leave the identity file blank to use your existing connection defaults. Terminals open in the project folder, or the home folder if it's blank. For another folder on this server, add another SSH project.")
            }
        }
    }

    private var nameSection: some View {
        Section {
            TextField("Project name", text: nameBinding)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($nameFocused)
                .onChange(of: nameFocused) { _, focused in
                    // Left empty, the field goes back to the suggestion.
                    guard !focused, mode == .ssh, draft.name.trimmed.isEmpty else { return }
                    draft.nameEdited = false
                    rederiveName()
                }
            if let taken = cloneDestination?.taken {
                Button("Add That Folder as a Project") {
                    draft.localRoot = taken
                    mode = .local
                }
            }
        } footer: {
            if let taken = cloneDestination?.taken {
                Text("\(taken) already exists. Change the name, or add that folder as a project.")
                    .foregroundStyle(.red)
            } else if let path = cloneDestination?.path {
                Text("Clones into \(path)")
            } else if mode == .ssh, !draft.nameEdited, let hint = sshName.hint {
                Text(hint)
            } else {
                Text("Used to label the project. Filled in from your choice above — edit it if you like.")
            }
        }
    }

    private var cloneDestination: CloneDestination? {
        mode == .clone
            ? CloneDestination(parent: draft.cloneParent.trimmed, siblings: draft.cloneSiblings, name: ProjectNames.slugify(draft.name))
            : nil
    }

    /// Turns a pasted git clone command or a plain address into the repository's URL.
    private func tidyCloneUrl() {
        let input = CloneInput(draft.cloneUrl)
        if input.url != draft.cloneUrl { draft.cloneUrl = input.url }
        if !input.branch.isEmpty { draft.branch = input.branch }
    }

    // MARK: SSH picker helpers

    private var sshHostsLoading: Bool {
        !model.sshHostsLoaded && model.sshHostsError == nil && model.sshHosts.isEmpty
    }

    // Show the manual fields once a host (or "enter manually") is picked, when the
    // Mac reports no saved hosts, or when they couldn't be loaded — mirrors the
    // desktop's `showFields`.
    private var sshFieldsVisible: Bool {
        if !draft.hostPick.isEmpty { return true }
        if model.sshHostsError != nil { return true }
        return model.sshHostsLoaded && model.sshHosts.isEmpty
    }

    private func hostPickLabel(_ h: SshHostInfo) -> String {
        h.user.isEmpty ? h.name : "\(h.name) — \(h.user)"
    }

    private func applyHostPick(_ pick: String) {
        if pick.isEmpty || pick == Self.manualHostPick {
            if pick == Self.manualHostPick {
                draft.host = ""
                draft.user = ""
                draft.port = "22"
                draft.identityFile = ""
            }
            rederiveName()
            return
        }
        guard let match = model.sshHosts.first(where: { $0.name == pick }) else { return }
        // Use the host alias, not its resolved address, so the connection still
        // applies any alias-scoped options configured for it.
        draft.host = match.name
        draft.user = match.user
        draft.port = match.port > 0 ? String(match.port) : "22"
        draft.identityFile = match.identityFile
        rederiveName()
    }

    // If the user edits Host after picking a saved host, drop back to manual so the
    // picker's label doesn't misrepresent what they're connecting to.
    private func detachHostPickIfEdited() {
        guard !draft.hostPick.isEmpty, draft.hostPick != Self.manualHostPick else { return }
        let expected = model.sshHosts.first(where: { $0.name == draft.hostPick })?.name ?? ""
        if draft.host != expected { draft.hostPick = Self.manualHostPick }
    }

    // MARK: name derivation

    // The TextField writes through this binding, so a user edit latches
    // `nameEdited`; the auto-derivation in `rederiveName` mutates `draft.name`
    // directly and leaves the latch alone.
    private var nameBinding: Binding<String> {
        Binding(
            get: { draft.name },
            set: { newValue in
                draft.name = newValue
                draft.nameEdited = true
            }
        )
    }

    private func rederiveName() {
        guard !draft.nameEdited else { return }
        draft.name = suggestedName
    }

    private var suggestedName: String {
        switch mode {
        case .local:
            return ProjectNames.slugify(ProjectNames.lastPathComponent(draft.localRoot))
        case .clone:
            return ProjectNames.slugify(ProjectNames.repoName(from: CloneInput(draft.cloneUrl).url))
        case .ssh:
            return sshName.name
        }
    }

    private var sshName: SshProjectName {
        SshProjectName(dir: draft.remoteDir, user: draft.user, host: draft.host, taken: Set(model.projects.map(\.name)))
    }

    // MARK: shared rows & submit

    private func folderRow(label: String, value: String) -> some View {
        HStack {
            Text(label).foregroundStyle(.primary)
            Spacer()
            Text(value.isEmpty ? "Choose…" : value)
                .foregroundStyle(value.isEmpty ? .secondary : .primary)
                .lineLimit(1)
                .truncationMode(.middle)
        }
    }

    private var mutationErrorPresented: Binding<Bool> {
        Binding(get: { model.configMutationError != nil },
                set: { if !$0 { model.configMutationError = nil } })
    }

    private func submit() {
        guard canCreate else { return }
        Haptics.tap()
        pendingToken = model.configMutationDoneToken
        let name = ProjectNames.slugify(draft.name)
        switch mode {
        case .local:
            model.createProject(name: name, root: draft.localRoot.trimmed)
        case .clone:
            let input = CloneInput(draft.cloneUrl)
            let branch = draft.branch.trimmed
            model.cloneProject(name: name, url: input.url, branch: branch.isEmpty ? input.branch : branch,
                               destParent: draft.cloneParent.trimmed)
        case .ssh:
            let ssh: [String: Any] = [
                "host": draft.host.trimmed,
                "user": draft.user.trimmed,
                "port": Int(draft.port.trimmed) ?? 22,
                "key": draft.identityFile.trimmed,
                "dir": draft.remoteDir.trimmed,
            ]
            model.createSshProject(name: name, ssh: ssh)
        }
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
