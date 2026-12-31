import SwiftUI

/// The server's fields of the add-project sheet: a saved host to fill them in, the
/// connection, then the key and the folder.
struct SshProjectSection: View {
    @Environment(AppModel.self) private var model
    @Binding var draft: AddProjectDraft
    let rederiveName: () -> Void

    @FocusState private var hostFocused: Bool

    private var fault: SshFault? { model.sshCheck.fault }

    var body: some View {
        if hostsLoading {
            Section {
                HStack {
                    ProgressView()
                    Text("Looking for saved hosts…").foregroundStyle(.secondary)
                }
            }
        }

        if !model.sshHosts.isEmpty {
            Section {
                Picker("Connect to host", selection: hostPick) {
                    Text("Select…").tag("")
                    ForEach(model.sshHosts) { h in
                        Text(hostPickLabel(h)).tag(h.name)
                    }
                    Text("Enter manually").tag(AddProjectDraft.manualHostPick)
                }
            } footer: {
                Text("Pick a saved host to fill in its details, or enter a new one.")
            }
        }

        if fieldsVisible {
            connection
            folder
        }
    }

    private var connection: some View {
        Section {
            VStack(alignment: .leading, spacing: 4) {
                TextField("Host", text: $draft.host)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($hostFocused)
                    .foregroundStyle(color(.host))
                    .onChange(of: draft.host) { old, new in
                        if pastedText(from: old, to: new) != nil { draft.settleHost() }
                        detachHostPickIfEdited()
                        rederiveName()
                    }
                    .onChange(of: hostFocused) { _, focused in if !focused { draft.settleHost() } }
                // Said once the field has been left, not while it's typed.
                if let problem = SshHostLine.problem(draft.host), !hostFocused {
                    Text(problem).font(.footnote).foregroundStyle(.orange)
                } else if let line = draft.hostCameFrom {
                    Text("From “\(line)”").font(.footnote).foregroundStyle(.secondary)
                }
            }
            TextField("User", text: $draft.user)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .foregroundStyle(color(.user))
                .onChange(of: draft.user) { _, _ in rederiveName() }
            TextField("Port", text: $draft.port)
                .keyboardType(.numberPad)
                .foregroundStyle(color(.port))
        } header: {
            Text("Connection")
        } footer: {
            if let fault, !Self.folderFields.contains(fault.field) {
                Text(fault.words).foregroundStyle(.red)
            } else {
                Text("Opens one folder on a server as a project. Its terminals, services, and actions run over SSH, and nothing is installed on the server. Keeping several projects on this server? Set it up as a Linux host in lpm on your Mac instead.")
            }
        }
    }

    private var folder: some View {
        Section {
            TextField("Identity file (optional)", text: $draft.identityFile)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .foregroundStyle(color(.key))
            TextField("Project folder on the server (optional)", text: $draft.remoteDir)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .foregroundStyle(color(.dir))
                .onChange(of: draft.remoteDir) { _, _ in rederiveName() }
        } footer: {
            if let fault, Self.folderFields.contains(fault.field) {
                Text(fault.words).foregroundStyle(.red)
            } else {
                Text("Leave the identity file blank to use your existing connection defaults. Terminals open in the project folder, or the home folder if it's blank. For another folder on this server, add another SSH project.")
            }
        }
    }

    private static let folderFields: [SshFault.Field?] = [.key, .dir]

    private func color(_ field: SshFault.Field) -> Color {
        fault?.field == field ? .red : .primary
    }

    // MARK: host picker

    private var hostsLoading: Bool {
        !model.sshHostsLoaded && model.sshHostsError == nil && model.sshHosts.isEmpty
    }

    // Show the manual fields once a host (or "enter manually") is picked, when the
    // Mac reports no saved hosts, or when they couldn't be loaded — mirrors the
    // desktop's `showFields`.
    private var fieldsVisible: Bool {
        if !draft.hostPick.isEmpty { return true }
        if model.sshHostsError != nil { return true }
        return model.sshHostsLoaded && model.sshHosts.isEmpty
    }

    private func hostPickLabel(_ h: SshHostInfo) -> String {
        h.user.isEmpty ? h.name : "\(h.name) — \(h.user)"
    }

    // Only a pick made in the list fills in or clears the fields, so typing another
    // host keeps what is typed.
    private var hostPick: Binding<String> {
        Binding(get: { draft.hostPick }, set: { pick in
            draft.hostPick = pick
            applyHostPick(pick)
        })
    }

    private func applyHostPick(_ pick: String) {
        if pick.isEmpty || pick == AddProjectDraft.manualHostPick {
            if pick == AddProjectDraft.manualHostPick {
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
        guard !draft.hostPick.isEmpty, draft.hostPick != AddProjectDraft.manualHostPick else { return }
        if draft.host != draft.hostPick { draft.hostPick = AddProjectDraft.manualHostPick }
    }
}
