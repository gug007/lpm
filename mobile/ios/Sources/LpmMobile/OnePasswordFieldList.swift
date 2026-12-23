import SwiftUI

/// The filled-in fields of one 1Password item, by name only.
struct OnePasswordFieldList: View {
    @Environment(AppModel.self) private var model
    let project: String
    let item: OnePasswordItem
    let onPick: (String) -> Void

    @State private var fields: [OnePasswordField]?
    @State private var error: String?

    var body: some View {
        List(fields ?? []) { field in
            Button { onPick(field.reference) } label: {
                HStack {
                    Label(field.label, systemImage: field.secret ? "key" : "textformat")
                    Spacer()
                    Text(field.section).foregroundStyle(.secondary)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .overlay {
            OnePasswordListState(loaded: fields != nil, empty: fields?.isEmpty == true, error: error,
                         waiting: "Opening 1Password…", none: "Nothing Is Filled In Here", retry: load)
        }
        .navigationTitle(item.title)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear(perform: load)
    }

    private func load() {
        guard fields == nil else { return }
        error = nil
        Task {
            do {
                fields = try await model.envSecrets.fields(project, of: item)
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}
