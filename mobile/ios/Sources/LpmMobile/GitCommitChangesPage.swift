import SwiftUI

/// One file's changes, each to include in the commit or leave for later, pushed from
/// the commit sheet's file list.
struct GitCommitChangesPage: View {
    @Environment(AppModel.self) private var model
    let project: String
    let file: GitFile
    @Binding var draft: CommitDraft
    @State private var reading = Reading.loading
    @State private var attempt = 0

    private enum Reading {
        case loading, failed(String), whole
        /// The file as it was read, and each change's lines to draw.
        case changes(CommitFileChanges, [[DiffBlock]])

        var loading: Bool { if case .loading = self { true } else { false } }
    }

    private var diff: String? { model.git.diffs[model.git.diffKey(project, file.path)]?.diff }

    var body: some View {
        Form {
            switch reading {
            case .loading: Section { InlineDiffLoading().listRowInsets(EdgeInsets()) }
            case .failed(let message):
                Section { InlineDiffError(message: message) { attempt += 1 }.listRowInsets(EdgeInsets()) }
            case .whole:
                Section {
                    InlineNote(icon: "doc.plaintext", text: "This file only goes in whole.").listRowInsets(EdgeInsets())
                }
            case .changes(let found, let blocks): changes(found, blocks)
            }
        }
        .navigationTitle(file.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                let whole = draft.includes(file.path) && !draft.inPart(file.path)
                Button(whole ? "Deselect All" : "Select All") { draft.include(file.path, !whole) }
                    .disabled(reading.loading)
            }
        }
        // Read again whenever the file's diff changes, so the ticks stay on what's there.
        .task(id: [diff?.hashValue ?? 0, attempt]) { await read() }
        .onDisappear { draft.looked(at: file.path) }
    }

    private func changes(_ found: CommitFileChanges, _ blocks: [[DiffBlock]]) -> some View {
        let ticked = draft.ticked(file.path, in: found)
        return ForEach(found.changes.indices, id: \.self) { i in
            let change = found.changes[i]
            Section {
                Button { draft.toggleChange(file.path, found, i) } label: {
                    HStack(spacing: 12) {
                        CommitCheckmark(mark: ticked.contains(i) ? .all : .none)
                        Text("Line \(change.newStart)")
                            .font(.subheadline.weight(.semibold))
                        Spacer(minLength: 8)
                        DiffStat(added: change.added.count, removed: change.removed.count)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Commit the change at line \(change.newStart)")
                .accessibilityValue(ticked.contains(i) ? "Included" : "Excluded")
                .accessibilityAddTraits(.isButton)
                ForEach(blocks[i]) { block in
                    WrappedDiffCodeBlock(block: block)
                        .opacity(ticked.contains(i) ? 1 : 0.5)
                        .listRowInsets(EdgeInsets())
                        .listRowSeparator(.hidden)
                }
            } header: {
                if i == 0 {
                    Text(Self.summary(ticked: ticked.count, of: found))
                        .font(.footnote)
                        .textCase(nil)
                }
            }
        }
    }

    private func read() async {
        if case .failed = reading { reading = .loading }
        do {
            let found = try await model.gitExtras.fileChanges(project, path: file.path)
            let ext = (file.path as NSString).pathExtension
            let blocks = await Task.detached(priority: .userInitiated) {
                found?.changes.map { ParsedDiff($0.diff, ext: ext).blocks.filter { $0.kind == .code } } ?? []
            }.value
            guard !Task.isCancelled else { return }
            draft.follow(file.path, found, by: .text)
            reading = found.map { .changes($0, blocks) } ?? .whole
        } catch {
            if !Task.isCancelled { reading = .failed(error.localizedDescription) }
        }
    }

    static func summary(ticked: Int, of file: CommitFileChanges) -> String {
        let total = file.changes.count
        let mode = file.modeChanged && ticked < total ? " The file's new permissions go in with all of them." : ""
        if ticked == 0 { return "\(total) changes. Tick the ones to commit." + mode }
        if ticked == total { return "\(total) changes. Untick one to leave it for later." }
        return "\(ticked) of \(total) changes \(ticked == 1 ? "goes" : "go") in. "
            + "The rest \(total - ticked == 1 ? "stays" : "stay") uncommitted." + mode
    }
}
