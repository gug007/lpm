import SwiftUI

/// Collects an action's declared inputs before it runs (mirrors the desktop inputs
/// modal). Values are relayed as-is; the Mac substitutes them into the command's
/// `{{key}}` tokens. If the action also needs confirmation, the button reads "Next"
/// and the confirm modal follows.
struct ActionInputsSheet: View {
    @Environment(\.dismiss) private var dismiss
    let action: Action
    /// Values to start with, ahead of the defaults (a page's `lpm.run`).
    var initial: [String: String] = [:]
    /// Asked as the action is set to wait for this, so nothing waits on an
    /// answer later; it has no confirmation, since setting it is the decision.
    var runAfter: RunAfterOption? = nil
    let onSubmit: ([String: String]) -> Void

    @State private var values: [String: String] = [:]

    private func value(_ input: ActionInput) -> String {
        (values[input.key] ?? input.defaultValue).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    private var canSubmit: Bool {
        action.inputs.allSatisfy { !$0.required || !value($0).isEmpty }
    }

    var body: some View {
        NavigationStack {
            Form {
                if let runAfter {
                    Section {
                        HStack(spacing: 8) {
                            Image(systemName: "clock")
                                .foregroundStyle(RunAfterChip.amber)
                            Text("Runs once, after \(runAfter.label)")
                            Spacer(minLength: 8)
                            if !runAfter.now.isEmpty {
                                Text(runAfter.now).foregroundStyle(.secondary)
                            }
                        }
                        .font(.footnote)
                        .listRowBackground(RunAfterChip.wash)
                    }
                }
                ForEach(action.inputs) { input in
                    Section {
                        if input.isSelect {
                            // Every option on its own row, as the desktop lists its
                            // radio buttons; the section header already names it.
                            Picker(input.label, selection: binding(for: input)) {
                                ForEach(input.options) { opt in
                                    Text(opt.label).tag(opt.value)
                                }
                            }
                            .pickerStyle(.inline)
                            .labelsHidden()
                        } else if input.isSecret {
                            SecretInputField(label: input.label,
                                             placeholder: input.placeholder.isEmpty ? input.label : input.placeholder,
                                             text: binding(for: input))
                        } else {
                            TextField(input.placeholder.isEmpty ? input.label : input.placeholder,
                                      text: binding(for: input), axis: .vertical)
                                .lineLimit(1...4)
                                .autocorrectionDisabled()
                                .textInputAutocapitalization(.never)
                        }
                    } header: {
                        HStack(spacing: 3) {
                            Text(input.label)
                            if input.required { Text("*").foregroundStyle(.red) }
                        }
                    }
                }
                let command = ActionCommand.parts(action, answers)
                if !command.isEmpty {
                    Section("Runs") { ActionCommandPreview(parts: command) }
                }
            }
            .navigationTitle(action.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(submitLabel) { submit() }.disabled(!canSubmit)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Color(.systemBackground))
        .onAppear {
            for input in action.inputs where values[input.key] == nil {
                if let given = initial[input.key] {
                    values[input.key] = given
                } else if input.isSelect && input.defaultValue.isEmpty {
                    values[input.key] = input.options.first?.value ?? ""
                } else {
                    values[input.key] = input.defaultValue
                }
            }
        }
    }

    private var submitLabel: String {
        if let runAfter { return "Run \(runAfter.chip)" }
        return action.confirm ? "Next" : "Run"
    }

    private func binding(for input: ActionInput) -> Binding<String> {
        Binding(get: { values[input.key] ?? input.defaultValue },
                set: { values[input.key] = $0 })
    }
    private var answers: [String: String] {
        var out: [String: String] = [:]
        for input in action.inputs { out[input.key] = values[input.key] ?? input.defaultValue }
        return out
    }
    private func submit() {
        onSubmit(answers)
        dismiss()
    }
}
