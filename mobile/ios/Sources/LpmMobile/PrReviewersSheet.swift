import SwiftUI

/// Who reviews your pull request: everyone with access to the repository, those
/// asked checked, with where the ones who reviewed stand. Save asks the new ones
/// and stops asking the ones unchecked.
struct PrReviewersSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let key: PrKey

    @State private var picked: Set<String>?
    @State private var query = ""
    @State private var savedAt = 0

    private var store: PrReviewStore { model.prReview }
    private var choices: PrReviewerChoices? { store.choices[key] }
    private var saving: Bool { store.savingReviewers.contains(key) }

    var body: some View {
        NavigationStack {
            Group {
                if let choices {
                    list(choices)
                } else if let error = store.choicesErrors[key] {
                    List { InlineDiffError(message: error) { store.loadReviewers(key) }.listRowInsets(EdgeInsets()) }
                } else {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationTitle("Reviewers")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if saving {
                        ProgressView()
                    } else {
                        Button("Save") { save() }.fontWeight(.semibold).disabled(changes == nil)
                    }
                }
            }
        }
        .onAppear {
            savedAt = store.reviewersSaved
            if let choices { picked = Set(choices.requested) }
            store.loadReviewers(key)
        }
        .onChange(of: choices) { old, choices in
            guard let choices else { return }
            picked = choices.keeping(picked, from: old)
        }
        .onChange(of: store.reviewersSaved) { _, saved in
            if saved != savedAt {
                Haptics.success()
                dismiss()
            }
        }
    }

    private func list(_ choices: PrReviewerChoices) -> some View {
        let shown = choices.candidates.filter { query.isEmpty || $0.localizedCaseInsensitiveContains(query) }
        return List {
            Section {
                ForEach(shown, id: \.self) { login in
                    Button { toggle(login) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(login).foregroundStyle(.primary)
                                if let reviewed = choices.reviewed.first(where: { $0.login == login }) {
                                    Text(reviewed.label).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            if picked?.contains(login) == true {
                                Image(systemName: "checkmark").foregroundStyle(Color.accentColor).fontWeight(.semibold)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(picked?.contains(login) == true ? .isSelected : [])
                }
            } footer: {
                if let error = store.reviewerErrors[key] {
                    Text(error).foregroundStyle(.red)
                } else if choices.candidates.isEmpty {
                    Text("GitHub lists nobody else who can review this repository.")
                } else {
                    Text("Checked people are asked to review. GitHub tells them.")
                }
            }
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Find someone")
        .disabled(saving)
    }

    private func toggle(_ login: String) {
        var set = picked ?? []
        if set.remove(login) == nil { set.insert(login) }
        picked = set
    }

    /// Who to ask and who to stop asking; nil while nothing changed.
    private var changes: (add: [String], remove: [String])? {
        guard let choices, let picked else { return nil }
        let asked = Set(choices.requested)
        let add = picked.subtracting(asked).sorted()
        let remove = asked.subtracting(picked).sorted()
        return add.isEmpty && remove.isEmpty ? nil : (add, remove)
    }

    private func save() {
        guard let changes else { return }
        store.saveReviewers(key, add: changes.add, remove: changes.remove)
    }
}
