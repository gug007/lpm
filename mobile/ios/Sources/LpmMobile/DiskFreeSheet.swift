import SwiftUI

/// Frees space on the Mac: what would go first, then how far it is, then what that
/// freed. It goes on there when the sheet is closed.
struct DiskFreeSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    /// Whether this sheet has seen a cleanup, so what the last one freed is news.
    @State private var saw = false

    private var store: DiskStore { model.disk }
    private var isGoing: Bool { store.starting || store.state?.cleaning != nil }

    var body: some View {
        NavigationStack {
            List {
                if let state = store.state {
                    if isGoing {
                        progress(state.cleaning)
                    } else if saw, store.error == nil, let cleaned = state.cleaned {
                        done(cleaned, free: state.free)
                    } else {
                        ask(state)
                    }
                }
            }
            .navigationTitle("Free Up Space")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }.fontWeight(.semibold)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .onChange(of: isGoing, initial: true) { _, going in if going { saw = true } }
    }

    @ViewBuilder
    private func ask(_ state: MacDisk) -> some View {
        let found = state.comesBack
        Section {
            ForEach(found?.groups ?? [], id: \.name) { group in
                LabeledContent(group.name) { Text(MacDisk.size(group.bytes)).monospacedDigit() }
            }
            if found == nil {
                HStack(spacing: 10) {
                    ProgressView()
                    Text("Adding up what comes back by itself…").foregroundStyle(.secondary)
                }
            } else if found?.groups.isEmpty == true {
                Text(state.line(noun: model.link.noun))
            }
        } footer: {
            if found?.groups.isEmpty == false {
                Text("All of it comes back by itself when it's needed. Nothing that is in use goes.")
            }
        }
        if let bytes = found?.bytes, bytes > 0 {
            Section {
                Button("Free \(MacDisk.size(bytes))") { store.clean() }
                    .disabled(!model.link.isReady)
            } footer: {
                if let error = store.error { Text(error).foregroundStyle(.red) }
            }
        }
    }

    private func progress(_ step: MacDisk.Cleaning?) -> some View {
        Section {
            VStack(alignment: .leading, spacing: 10) {
                Text(step.map { "Freed \($0.line)" } ?? "Starting…").font(.headline).monospacedDigit()
                ProgressView(value: step?.fraction ?? 0)
                Text(step?.name.isEmpty == false ? step?.name ?? "" : " ")
                    .font(.footnote).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
            }
            .padding(.vertical, 6)
        } footer: {
            Text("This goes on when you close the app.")
        }
    }

    private func done(_ cleaned: MacDisk.Cleaned, free: Int64?) -> some View {
        Section {
            Label {
                VStack(alignment: .leading, spacing: 2) {
                    Text(cleaned.freed > 0 ? "Freed \(MacDisk.size(cleaned.freed))" : "Nothing was freed").font(.headline)
                    if let free { Text("\(MacDisk.size(free)) is free now.").foregroundStyle(.secondary) }
                }
            } icon: {
                Image(systemName: cleaned.freed > 0 ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                    .foregroundStyle(cleaned.freed > 0 ? .green : .orange)
            }
        } footer: {
            if let problem = cleaned.problem { Text(problem) }
        }
    }
}
