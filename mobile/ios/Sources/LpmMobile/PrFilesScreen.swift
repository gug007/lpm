import SwiftUI

/// A pull request's files as GitHub has them, every line its own row: tap one to
/// leave a note under it, which goes with your review. A file's header folds it, and
/// marking it viewed folds it away until it changes.
struct PrFilesScreen: View {
    @Environment(AppModel.self) private var model
    let key: PrKey
    let title: String

    @State private var folds: [String: Bool] = [:]
    @State private var editing: PrNoteTarget?

    private var store: PrReviewStore { model.prReview }
    private var files: [PrFile]? { store.files[key] }

    var body: some View {
        List {
            if let files {
                if store.filesMore[key] == true {
                    note("list.bullet", "Showing the first \(files.count) files. Open the pull request on GitHub for the rest.")
                }
                ForEach(files) { file in
                    Section {
                        if !isFolded(file) { content(file) }
                    } header: {
                        PrFileHeader(
                            file: file,
                            notes: notes(file.path).count,
                            folded: isFolded(file),
                            viewed: store.isViewed(key, file),
                            changedSinceViewed: store.changedSinceViewed(key, file),
                            onToggle: { withAnimation { folds[file.path] = !isFolded(file) } },
                            onToggleViewed: {
                                withAnimation {
                                    folds[file.path] = nil
                                    store.toggleViewed(key, file)
                                }
                            }
                        )
                    }
                }
            } else if let error = store.filesErrors[key] {
                InlineDiffError(message: error) { store.loadFiles(key) }.listRowInsets(EdgeInsets())
            } else {
                InlineDiffLoading().listRowInsets(EdgeInsets())
            }
        }
        .listStyle(.plain)
        .environment(\.defaultMinListRowHeight, 0)
        .onPlainGround()
        .navigationTitle("Files changed")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: model.connection == .ready) {
            if model.connection == .ready, files == nil { store.loadFiles(key) }
        }
        .onAppear { store.openedFiles(key) }
        .sheet(item: $editing) { PrNoteSheet(key: key, target: $0).environment(model) }
    }

    @ViewBuilder
    private func content(_ file: PrFile) -> some View {
        if file.binary {
            BinaryFileRow(picture: ChangedPicture(project: key.project, path: file.path, status: file.status,
                                                  oldPath: file.previousPath, review: .pr(key.number),
                                                  stamp: store.filesCommit[key] ?? ""))
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
        } else if file.tooBig {
            note("scissors", "This diff is too big to show here. Open the pull request on GitHub to read it.")
        } else if file.diff.isEmpty {
            note("doc.plaintext", file.previousPath.map { "Renamed from \($0)" } ?? "No changes to show")
        } else if let parsed = store.parsed[key]?[file.path] {
            let notes = notes(file.path)
            ForEach(parsed.blocks) { block in
                if block.kind == .hunk {
                    HunkSeparator(gap: block.gap, context: block.hunkContext, indent: block.indentHint)
                        .listRowInsets(EdgeInsets())
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color(.secondarySystemFill))
                } else {
                    ForEach(block.lines) { line in
                        lineRow(file.path, parsed.lines[line.id], line, notes: notes)
                    }
                }
            }
            if file.truncated { note("scissors", "This diff is too long to show in full.") }
        } else {
            InlineDiffLoading().listRowInsets(EdgeInsets()).listRowSeparator(.hidden)
        }
    }

    @ViewBuilder
    private func lineRow(_ path: String, _ source: DiffLine, _ line: DiffCodeLine, notes: [PrLineNote]) -> some View {
        let target = PrNoteTarget(path: path, line: source, commit: store.filesCommit[key] ?? "")
        let note = target.flatMap { t in notes.first { $0.id == t.id } }
        Button {
            if let target { editing = target }
        } label: {
            DiffLineRow(line: line, noted: note != nil)
        }
        .buttonStyle(.plain)
        .disabled(target == nil)
        .accessibilityHint(note == nil ? "Leaves a note on this line" : "Edits your note")
        .listRowInsets(EdgeInsets())
        .listRowSeparator(.hidden)
        if let note, let target {
            LineNoteCard(title: "Your note", text: note.body,
                         spoken: "Your note on line \(note.line): \(note.body)") { editing = target }
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
        }
    }

    private func notes(_ path: String) -> [PrLineNote] {
        (store.notes[key] ?? []).filter { $0.path == path }
    }

    private func isFolded(_ file: PrFile) -> Bool {
        folds[file.path] ?? store.isViewed(key, file)
    }

    private func note(_ icon: String, _ text: String) -> some View {
        InlineNote(icon: icon, text: text)
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
    }
}

/// The line a note goes on: the new file's for an added or unchanged line, the
/// old file's for a removed one, as GitHub's review comments name them.
struct PrNoteTarget: Identifiable {
    let path: String
    let line: Int
    let side: PrLineNote.Side
    let code: String
    /// The commit the line was shown at.
    let commit: String

    var id: String { "\(path)\u{0}\(side.rawValue)\u{0}\(line)" }

    init?(path: String, line: DiffLine, commit: String) {
        guard let spot = line.noteSpot else { return nil }
        self.path = path
        self.line = spot.line
        side = spot.side
        code = line.kind.marker + line.text
        self.commit = commit
    }
}
