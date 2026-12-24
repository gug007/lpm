import SwiftUI

/// A variable's value in the service editor: typed here, or a reference to where
/// the secret is kept, chosen from the menu beside it.
struct EnvValueCell: View {
    @Environment(AppModel.self) private var model
    let project: String
    let name: String
    @Binding var value: String

    @State private var asksValue = false
    @State private var asksName = false
    @State private var typed = ""
    @State private var picking = false
    @State private var error: String?
    /// A reference typed by hand stays text until the field is left; a pasted one is whole.
    @State private var typing = false
    @FocusState private var focused: Bool

    private var secrets: EnvSecretStore { model.envSecrets }
    private var secret: EnvSecret? { EnvSecret(value) }
    private var state: EnvSecretState? { secrets.states[value] }
    private var reference: String {
        secret?.store == .keychain ? value : EnvSecret.keychainReference(project: project, key: name)
    }

    var body: some View {
        HStack(spacing: 4) {
            if let secret, !typing {
                Menu { choices } label: { label(secret) }
                    .buttonStyle(.plain)
            } else {
                TextField("value", text: text)
                    .focused($focused)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                    .font(.system(.callout, design: .monospaced))
                if secrets.available {
                    Menu { choices } label: {
                        Image(systemName: "key").foregroundStyle(.secondary)
                    }
                    .accessibilityLabel("Where the value is kept")
                }
            }
        }
        .onChange(of: focused) {
            guard !focused, typing else { return }
            typing = false
            Task { await secrets.look(project, [value]) }
        }
        .alert(secrets.stores.keychainLabel, isPresented: $asksValue) {
            SecureField("Value", text: $typed)
            Button("Cancel", role: .cancel) {}
            Button("Save", action: keep)
        } message: {
            Text("Kept as \(EnvSecret(reference)?.place ?? ""). The config holds only that name.")
        }
        .alert("Name the variable first", isPresented: $asksName) {}
        .alert("Couldn’t keep it", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })) {
        } message: {
            Text(error ?? "")
        }
        .sheet(isPresented: $picking) {
            OnePasswordPicker(project: project) { picked in
                value = picked
                Task { await secrets.check(project, picked) }
            }
        }
    }

    private var text: Binding<String> {
        Binding { value } set: { new in
            guard new != value else { return }
            typing = EnvSecret.isTyped(new, over: value)
            value = new
        }
    }

    @ViewBuilder
    private var choices: some View {
        if secret?.store == .onePassword {
            Button("Check", systemImage: "arrow.clockwise") {
                Task { await secrets.check(project, value) }
            }
            Divider()
        }
        Button("Plain Text", systemImage: secret == nil ? "checkmark" : "textformat") {
            if secret != nil { value = "" }
        }
        Button(secret?.store == .keychain ? "Change the Value…" : secrets.stores.keychainLabel,
               systemImage: "key", action: toKeychain)
        Button("1Password…", systemImage: "lock.rectangle") { picking = true }
    }

    private func label(_ secret: EnvSecret) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(secret.place)
                .font(.callout)
                .lineLimit(1)
                .truncationMode(.middle)
            HStack(spacing: 4) {
                Text(secret.store == .keychain ? secrets.stores.keychainName : "1Password")
                    .foregroundStyle(.secondary)
                if secrets.checking.contains(value) {
                    Text("Checking…").foregroundStyle(.secondary)
                } else if let state, let word = state.word {
                    Text(word).foregroundStyle(state.isFound ? Color.green : Color.orange)
                }
            }
            .font(.caption)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func toKeychain() {
        guard !name.trimmed.isEmpty || secret?.store == .keychain else {
            asksName = true
            return
        }
        typed = secret == nil ? value : ""
        Task {
            // One this variable already has there is used as it is, unless there's a
            // value here to put in its place.
            await secrets.look(project, [reference])
            if secret?.store != .keychain, typed.trimmed.isEmpty, secrets.states[reference]?.isFound == true {
                value = reference
            } else {
                asksValue = true
            }
        }
    }

    private func keep() {
        let (kept, secret) = (reference, typed)
        typed = ""
        guard !secret.trimmed.isEmpty else { return }
        Task {
            do {
                try await secrets.save(project, reference: kept, secret: secret)
                value = kept
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

fileprivate extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
