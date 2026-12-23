import SwiftUI

/// An item in the Mac's 1Password, then the field of it that holds the value.
struct OnePasswordPicker: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let onPick: (String) -> Void

    @State private var items: [OnePasswordItem]?
    @State private var error: String?
    @State private var query = ""

    private var pasted: EnvSecret? {
        EnvSecret(query).flatMap { $0.store == .onePassword ? $0 : nil }
    }
    private var shown: [OnePasswordItem] {
        let needle = query.trimmed
        guard !needle.isEmpty else { return items ?? [] }
        return (items ?? []).filter { "\($0.title) \($0.vault)".localizedCaseInsensitiveContains(needle) }
    }

    var body: some View {
        NavigationStack {
            List {
                if let pasted {
                    Button(pasted.place) { pick(query.trimmed) }
                } else {
                    ForEach(shown) { item in
                        NavigationLink(value: item) {
                            LabeledContent(item.title, value: item.vault)
                        }
                    }
                }
            }
            .overlay {
                if pasted == nil {
                    OnePasswordListState(loaded: items != nil, empty: shown.isEmpty, error: error,
                                 waiting: "Opening 1Password…", none: "No matches", retry: load)
                }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always),
                        prompt: "Search or paste a reference")
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .navigationTitle("1Password")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: OnePasswordItem.self) { item in
                OnePasswordFieldList(project: project, item: item, onPick: pick)
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
        .onAppear(perform: load)
    }

    private func load() {
        guard items == nil else { return }
        error = nil
        Task {
            do { items = try await model.envSecrets.items(project) } catch { self.error = error.localizedDescription }
        }
    }

    private func pick(_ reference: String) {
        onPick(reference)
        dismiss()
    }
}

fileprivate extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
