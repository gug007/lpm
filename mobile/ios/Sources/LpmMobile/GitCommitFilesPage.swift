import SwiftUI

/// Every changed file, to include in the commit or leave out, pushed from the
/// commit sheet's Files row. One with several changes opens into them.
struct GitCommitFilesPage: View {
    @Environment(AppModel.self) private var model
    let project: String
    @Binding var draft: CommitDraft
    @State private var opened: GitFile?

    private var files: [GitFile] { model.git.snapshots[project]?.files ?? [] }
    private var allSelected: Bool { files.allSatisfy { draft.includes($0.path) && !draft.inPart($0.path) } }

    var body: some View {
        Form {
            Section {
                ForEach(files) { file in
                    CommitFileRow(project: project, file: file, selected: draft.includes(file.path),
                                  pick: draft.picks[file.path], open: opens(file) ? { opened = file } : nil) {
                        draft.toggle(file.path)
                    }
                }
            } footer: {
                Text("Only the selected files are committed.")
            }
        }
        .navigationTitle("Files")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button(allSelected ? "Deselect All" : "Select All") {
                    let include = !allSelected
                    for file in files { draft.include(file.path, include) }
                }
                .disabled(files.isEmpty)
            }
        }
        .navigationDestination(item: $opened) {
            GitCommitChangesPage(project: project, file: $0, draft: $draft)
        }
    }

    /// Only a changed file can go in in part, and one change is the whole of it.
    private func opens(_ file: GitFile) -> Bool {
        model.gitExtras.canCommitParts && file.status == "modified"
            && (model.git.parsedDiff(project, path: file.path)?.changeCount ?? 0) > 1
    }
}

/// A file in the commit list: its checkmark, status letter, name over folder, and
/// +N −M. The row includes or leaves it out; the arrow opens its changes.
private struct CommitFileRow: View {
    @Environment(AppModel.self) private var model
    let project: String
    let file: GitFile
    let selected: Bool
    let pick: CommitPick?
    let open: (() -> Void)?
    let toggle: () -> Void

    private var mark: CommitTick { selected ? (pick?.leavesSome == true ? .some : .all) : .none }

    var body: some View {
        HStack(spacing: 4) {
            Button(action: toggle) {
                HStack(spacing: 12) {
                    CommitCheckmark(mark: mark)
                    GitStatusBadge(status: file.status)
                    GitFileName(file: file)
                        .foregroundStyle(.primary)
                    Spacer(minLength: 8)
                    if let pick {
                        DiffStat(added: pick.added, removed: pick.removed)
                    } else if let parsed = model.git.parsedDiff(project, path: file.path) {
                        DiffStat(added: parsed.addedCount, removed: parsed.removedCount)
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(file.path)
            .accessibilityValue(pick?.leftText ?? (selected ? "Included" : "Excluded"))
            .accessibilityAddTraits(.isButton)
            if let open {
                Button(action: open) {
                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Choose changes in \(file.name)")
                .padding(.trailing, -12)
            }
        }
    }
}
