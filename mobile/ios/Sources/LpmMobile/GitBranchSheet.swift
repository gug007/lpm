import SwiftUI
import Foundation

/// The switch-branch sheet: loads the project's branches on appear, lists local
/// branches then remote-only ones with the current branch checkmarked, and checks
/// out the tapped branch. On a successful checkout the sheet dismisses; the model
/// refreshes the git snapshot and project list.
struct GitBranchSheet: View {
    @Environment(AppModel.self) private var model
    let project: Project
    @Environment(\.dismiss) private var dismiss

    @State private var creatingBranch = false
    @State private var asked: BusySwitch?
    @State private var query = ""

    private var name: String { project.name }
    private var branches: [GitBranch]? { model.git.branches[name] }
    private var creating: Bool { model.git.creatingBranch.contains(name) }
    private var loading: Bool { model.git.branchesLoading.contains(name) }
    private var error: String? { model.git.branchError[name] }
    private var current: String { model.git.currentBranch[name] ?? model.git.snapshots[name]?.branch ?? "" }
    private var checkingOut: String? { model.git.checkingOut[name] }

    private var shown: [GitBranch] {
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        return (branches ?? []).filter { trimmed.isEmpty || $0.name.localizedCaseInsensitiveContains(trimmed) }
    }
    private var localBranches: [GitBranch] { shown.filter { !$0.isRemote } }
    private var remoteBranches: [GitBranch] { shown.filter { $0.isRemote } }

    var body: some View {
        NavigationStack {
            Group {
                if let branches, !branches.isEmpty {
                    list
                } else if branches == nil, let error {
                    errorState(error)
                } else if branches == nil {
                    loadingState
                } else {
                    ContentUnavailableView("No branches", systemImage: "arrow.trianglehead.branch")
                }
            }
            .navigationTitle("Switch Branch")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Button { creatingBranch = true } label: {
                        if creating { ProgressView().controlSize(.small) }
                        else { Image(systemName: "plus") }
                    }
                    .disabled(creating)
                    .accessibilityLabel("New branch")
                }
            }
            .sheet(isPresented: $creatingBranch) {
                NewBranchSheet(project: name, from: current).environment(model)
            }
            .alert(asked?.title ?? "", isPresented: Binding(get: { asked != nil }, set: { if !$0 { asked = nil } }),
                   presenting: asked) { asked in
                Button("Cancel", role: .cancel) {}
                Button("Switch") { checkout(asked.branch) }
            } message: { asked in
                Text(asked.message)
            }
            .alert(
                "Couldn't switch branch",
                isPresented: Binding(
                    get: { branches != nil && !creatingBranch && model.git.branchError[name] != nil },
                    set: { if !$0 { model.git.branchError[name] = nil } }
                )
            ) {
                Button("OK", role: .cancel) { model.git.branchError[name] = nil }
            } message: {
                Text(model.git.branchError[name] ?? "")
            }
        }
        .onAppear { model.git.loadBranches(name) }
        .onChange(of: model.git.checkoutTick[name]) { _, _ in dismiss() }
    }

    private var list: some View {
        List {
            if !localBranches.isEmpty {
                Section("Local") {
                    ForEach(localBranches) { branchRow($0) }
                }
            }
            if !remoteBranches.isEmpty {
                Section("Remote") {
                    ForEach(remoteBranches) { branchRow($0) }
                }
            }
        }
        .overlay {
            if shown.isEmpty { ContentUnavailableView.search(text: query) }
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search branches")
    }

    private func branchRow(_ branch: GitBranch) -> some View {
        let isCurrent = !branch.isRemote && branch.name == current
        return HStack(spacing: 8) {
            Button {
                asked = BusySwitch(branch, in: model.projects.first { $0.name == name })
                if asked == nil { checkout(branch) }
            } label: {
                GitBranchRow(branch: branch, checked: isCurrent, busy: checkingOut == branch.name)
            }
            .buttonStyle(.plain)
            // Until the refresh lands the check mark can be on the branch it was
            // the last time the sheet opened.
            .disabled(isCurrent || checkingOut != nil || loading)
            .accessibilityAddTraits(isCurrent ? .isSelected : [])
            if let pull = model.git.branchPulls[name]?[branch.name] { GitBranchPullPill(pull: pull) }
        }
    }

    private func checkout(_ branch: GitBranch) {
        model.git.checkout(name, branch: branch.name, remote: branch.remote)
    }

    private var loadingState: some View {
        VStack(spacing: 12) {
            ProgressView()
            Text("Loading branches…")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func errorState(_ message: String) -> some View {
        ContentUnavailableView {
            Label("Couldn't load branches", systemImage: "exclamationmark.triangle")
        } description: {
            Text(message)
        } actions: {
            Button("Retry") { model.git.loadBranches(name) }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
        }
    }
}
