import SwiftUI

/// What an action can wait for right now, asked of the Mac (CI asks GitHub, so
/// it can take a few seconds). Picking one asks the action's questions first,
/// then has the Mac run it once that happens.
struct RunAfterSheet: View {
    let project: String
    let action: Action
    /// The wait being replaced: its option is left out, its answers start the questions.
    let current: RunAfterWait?

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var asking: RunAfterOption?
    @State private var armed = false

    private var store: RunAfterStore { model.runAfter }
    private var key: String { RunAfterWait.key(project, action.name) }
    private var options: [RunAfterOption]? {
        store.options[key].map { list in list.filter { current?.waitsOn($0) != true } }
    }

    var body: some View {
        NavigationStack {
            List {
                if let options {
                    if options.isEmpty {
                        Text(store.optionErrors[key] ?? "Nothing is running to wait for")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(options) { option in
                            RunAfterOptionRow(option: option) { pick(option) }
                        }
                    }
                } else {
                    HStack {
                        Spacer()
                        ProgressView()
                        Spacer()
                    }
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Run After")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Color(.systemGroupedBackground))
        .onAppear { store.loadOptions(project: project, action: action.name) }
        .sheet(item: $asking, onDismiss: { if armed { dismiss() } }) { option in
            ActionInputsSheet(action: action, initial: current?.inputValues ?? [:], runAfter: option) { values in
                arm(option, values)
            }
        }
    }

    private func pick(_ option: RunAfterOption) {
        if action.inputs.isEmpty {
            arm(option, [:])
            dismiss()
        } else {
            asking = option
        }
    }

    private func arm(_ option: RunAfterOption, _ values: [String: String]) {
        armed = true
        store.arm(project: project, action: action, option: option, inputValues: values)
    }
}
