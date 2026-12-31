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

/// The mobile equivalent of the desktop add-project flows: point lpm at a local
/// folder, clone a repository, or connect to a remote host over SSH. Presented as
/// a sheet; each mode settles through the shared config-mutation cluster, so the
/// Create button spins while the Mac works and the sheet dismisses on success.
struct AddProjectSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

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
            let draft = draft.settled
            if draft.host.trimmed.isEmpty { return "Enter a host to connect to." }
            if let problem = SshHostLine.problem(draft.host) { return problem }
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
                case .ssh: SshProjectSection(draft: $draft, rederiveName: rederiveName)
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
                    if model.configMutationInFlight || model.sshCheck.checking {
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
        .onChange(of: mode) { _, _ in
            model.sshCheck.clear()
            rederiveName()
        }
        .onChange(of: draft.sshTarget) { _, ssh in model.sshCheck.keep(for: ssh) }
        .onDisappear { model.sshCheck.clear() }
        .modifier(SshCheckAlerts(host: draft.host.trimmed))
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
        if mode == .ssh { return submitSsh() }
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
            break
        }
    }

    /// The Mac tries the server first, so what's wrong is fixed here and not in the
    /// project's config.
    private func submitSsh() {
        draft.settleHost()
        rederiveName()
        let ssh = draft.sshTarget
        model.sshCheck.run(ssh) {
            pendingToken = model.configMutationDoneToken
            model.createSshProject(name: ProjectNames.slugify(draft.name), ssh: ssh.payload)
        }
    }
}

private extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
