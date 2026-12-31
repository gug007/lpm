import SwiftUI

/// The desktop's New Branch dialog: a name, typed or taken from the open issue the branch
/// is for, which its pull request then closes. The Mac creates it off what's checked out.
struct NewBranchSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    /// The branch that's checked out, which the new one starts from.
    let from: String

    @State private var name = ""
    @State private var issue: RepoIssue?
    @FocusState private var typing: Bool

    private var creating: Bool { model.git.creatingBranch.contains(project) }
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("branch-name", text: $name)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($typing)
                        .submitLabel(.done)
                        .onSubmit { typing = false }
                } footer: {
                    Text(newBranchNote(from: from, uncommitted: model.git.snapshots[project]?.files.count ?? 0))
                }
                if model.gitExtras.canBranchFromIssue {
                    Section {
                        if let issue { picked(issue) } else { pickRow }
                    } footer: {
                        if let issue { Text("Its pull request closes #\(String(issue.number)).") }
                    }
                }
            }
            .navigationTitle("New Branch")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        model.git.createBranch(project, name: trimmed, issue: issue?.number)
                    } label: {
                        if creating {
                            ProgressView().controlSize(.small)
                        } else {
                            Text("Create").fontWeight(.semibold)
                        }
                    }
                    .disabled(trimmed.isEmpty || creating)
                }
            }
            .alert("Couldn't create the branch", isPresented: Binding(
                get: { model.git.branchError[project] != nil },
                set: { if !$0 { model.git.branchError[project] = nil } }
            )) {
                Button("OK", role: .cancel) { model.git.branchError[project] = nil }
            } message: {
                Text(model.git.branchError[project] ?? "")
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear { typing = true }
    }

    private var pickRow: some View {
        NavigationLink {
            BranchIssuePicker(project: project) { chosen in
                issue = chosen
                name = chosen.branch
            }
        } label: {
            Label("From Issue…", systemImage: "smallcircle.filled.circle")
        }
    }

    private func picked(_ issue: RepoIssue) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text("#\(String(issue.number))")
                .font(.subheadline.monospacedDigit())
                .foregroundStyle(.secondary)
            Text(issue.title).lineLimit(3)
            Spacer(minLength: 8)
            Button {
                if name == issue.branch { name = "" }
                self.issue = nil
            } label: {
                Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Don't start from this issue")
        }
    }
}
