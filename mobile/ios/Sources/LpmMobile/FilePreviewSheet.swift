import SwiftUI

/// A file to preview: a path tapped in a terminal (absolute, `~/…`, or relative
/// to the project) or a project file from the @-mention list. A tapped path can
/// have several readings (see pathtap.js); `paths` lists them most likely first
/// and the preview opens the first that exists. `line` is the `:line` suffix the
/// path carried, 0 when none.
struct FilePreviewTarget: Identifiable, Hashable {
    let project: String
    let paths: [String]
    let line: Int
    var id: String { project + "\n" + paths.joined(separator: "\n") + ":\(line)" }

    init(project: String, paths: [String], line: Int = 0) {
        self.project = project
        self.paths = paths
        self.line = line
    }

    init(project: String, path: String) { self.init(project: project, paths: [path]) }
}

/// Opens any file on the Mac, like the desktop's file viewer: text and code with
/// highlighting, Markdown rendered, video and audio in the system player, and
/// images, PDFs and documents through Quick Look. The file is copied over first,
/// with progress, then previewed from this iPhone.
struct FilePreviewSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let target: FilePreviewTarget
    /// Puts an `@path:line` mention in the prompt of the tab the file was opened
    /// from; nil where there's no prompt to put it in.
    var onMention: ((_ path: String, _ line: String) -> Void)? = nil
    @State private var fetch: FileFetch
    @State private var shownText = PreviewTextHandle()
    @State private var showDiff = false
    @State private var editing: URL?
    @State private var finding = false
    /// The tapped path's line, until the sheet steps to another image.
    @State private var line: Int

    init(target: FilePreviewTarget, onMention: ((_ path: String, _ line: String) -> Void)? = nil) {
        self.target = target
        self.onMention = onMention
        _fetch = State(initialValue: FileFetch(project: target.project, candidates: target.paths))
        _line = State(initialValue: target.line)
    }

    private var filename: String { (fetch.path as NSString).lastPathComponent }

    /// The file as git lists it, when it has changes.
    private var changedFile: GitFile? {
        guard let projectPath else { return nil }
        return model.git.snapshots[target.project]?.files.first { $0.path == projectPath }
    }

    /// The path the project knows the file by, as the Mac names it; nil outside
    /// the project. From a Mac that doesn't say, only a relative path counts.
    private var projectPath: String? {
        if let named = fetch.projectPath { return named.isEmpty ? nil : named }
        return relativeProjectPath(fetch.path)
    }

    /// The name to mention or copy: the project's, else the path on the Mac.
    private var shownPath: String { projectPath ?? fetch.path }

    private func subtitle(_ steps: ImageSteps?) -> String {
        let folder = (shownPath as NSString).deletingLastPathComponent
        return [folder, line > 0 ? "line \(line)" : "", steps?.label ?? ""]
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }

    /// The project, when the Mac lists its files.
    private var browsable: Project? {
        model.projects.first { $0.name == target.project && model.canBrowseFiles($0) }
    }

    /// The folder an image's neighbours are listed from; nil for any other file.
    private var imageFolder: String? {
        guard ImageSteps.isImage(filename), browsable != nil else { return nil }
        return ImageSteps.folder(projectPath: projectPath, absolutePath: fetch.absolutePath ?? fetch.path,
                                 outside: model.projectFiles.canLocatePaths)
    }

    private var steps: ImageSteps? {
        guard let folder = imageFolder,
              let entries = model.projectFiles.folder(target.project, folder).entries else { return nil }
        return ImageSteps.make(entries: entries, folder: folder, name: filename)
    }

    private func step(by delta: Int) {
        guard let steps, let path = delta < 0 ? steps.previous : steps.next else { return }
        open(path)
    }

    /// Another file in this one's place.
    private func open(_ path: String) {
        fetch.close()
        let next = FileFetch(project: target.project, candidates: [path])
        fetch = next
        line = 0
        next.start(model: model)
    }

    private var isReady: Bool {
        if case .ready = fetch.phase { return true }
        return false
    }

    /// A whole, small text file in the project, on a Mac that saves edits.
    private var editableURL: URL? {
        guard model.gitExtras.canWriteFiles, projectPath != nil,
              case .ready(let url, let kind, false) = fetch.phase, kind.isText,
              (fetch.total ?? 0) <= FileEditScreen.maxBytes else { return nil }
        return url
    }

    var body: some View {
        let steps = self.steps
        NavigationStack {
            Group {
                switch fetch.phase {
                case .loading:
                    loadingState
                case .failed(let message):
                    if fetch.missing {
                        FilePreviewMissing(path: model.projectPath(of: fetch.path, in: target.project) ?? fetch.path,
                                           onFind: browsable == nil ? nil : { finding = true },
                                           onRetry: { fetch.retry() })
                    } else {
                        errorState(message)
                    }
                case .ready(let url, let kind, let truncated):
                    FilePreviewContent(url: url, project: target.project, path: fetch.path,
                                       kind: kind, truncated: truncated, line: line,
                                       shownText: shownText, onMention: onMention,
                                       onSwipe: steps == nil ? nil : { step(by: $0) })
                }
            }
            .overlay {
                if let steps { ImageStepArrows(steps: steps) { step(by: $0) } }
            }
            // Listed again on each step, so images written since join the set.
            .task(id: [imageFolder, fetch.path]) {
                if let folder = imageFolder { model.projectFiles.load(target.project, folder) }
            }
            .navigationTitle(filename)
            .navigationBarTitleDisplayMode(.inline)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if isReady {
                    FilePreviewActions(
                        onMention: onMention.map { mention in { mentionFile(mention) } },
                        onDiff: changedFile == nil ? nil : { showDiff = true },
                        onFind: shownText.attached ? { shownText.find() } : nil,
                        onEdit: editableURL.map { url in { editing = url } },
                        onCopyPath: { UIPasteboard.general.string = shownPath })
                }
            }
            .navigationDestination(item: $editing) { url in
                if let projectPath {
                    FileEditScreen(project: target.project, path: projectPath, url: url) {
                        fetch.retry()
                        model.git.changed(target.project)
                    }
                    .environment(model)
                }
            }
            .navigationDestination(isPresented: $finding) {
                if let browsable {
                    FindFileScreen(project: browsable, name: filename) { path in
                        Haptics.tap()
                        finding = false
                        open(path)
                    }
                    .environment(model)
                }
            }
            .navigationDestination(isPresented: $showDiff) {
                if let project = model.projects.first(where: { $0.name == target.project }) {
                    GitReviewView(project: project, focus: changedFile?.path)
                        .environment(model)
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(filename).font(.headline).lineLimit(1)
                        let caption = subtitle(steps)
                        if !caption.isEmpty {
                            Text(caption)
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                                .truncationMode(.head)
                        }
                    }
                }
                if case .ready(let url, _, false) = fetch.phase {
                    ToolbarItem(placement: .primaryAction) {
                        ShareLink(item: url)
                    }
                }
            }
        }
        .onAppear {
            if fetch.model == nil { fetch.start(model: model) }
            if model.git.snapshots[target.project] == nil { model.git.load(target.project) }
        }
        .onDisappear { fetch.close() }
    }

    private func mentionFile(_ mention: (_ path: String, _ line: String) -> Void) {
        mention(shownPath, line > 0 ? ":\(line)" : "")
        Haptics.tap()
        dismiss()
    }

    private var loadingState: some View {
        VStack(spacing: 12) {
            Image(systemName: "doc")
                .font(.system(size: 40, weight: .light))
                .foregroundStyle(.secondary)
            Text(filename)
                .font(.headline)
                .multilineTextAlignment(.center)
            Text(fetch.path)
                .font(.caption.monospaced())
                .foregroundStyle(.secondary)
                .lineLimit(2)
                .truncationMode(.middle)
                .multilineTextAlignment(.center)
            progress
                .padding(.top, 8)
        }
        .padding(.horizontal, 32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder private var progress: some View {
        if let total = fetch.total, total > FileFetch.chunkSize {
            VStack(spacing: 6) {
                ProgressView(value: Double(fetch.received), total: Double(total))
                    .frame(maxWidth: 240)
                Text("\(Self.bytes(fetch.received)) of \(Self.bytes(total))")
                    .font(.footnote.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
        } else {
            ProgressView()
        }
    }

    private func errorState(_ message: String) -> some View {
        ContentUnavailableView {
            Label("Couldn't open the file", systemImage: "doc.questionmark")
        } description: {
            Text(message)
            Text(fetch.path)
                .font(.caption.monospaced())
                .lineLimit(3)
                .truncationMode(.middle)
        } actions: {
            Button("Retry") { fetch.retry() }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
        }
    }

    private static func bytes(_ n: Int64) -> String {
        ByteCountFormatter.string(fromByteCount: n, countStyle: .file)
    }
}

/// A tapped path read as the project's: a relative one, without its `./`. Nil for
/// an absolute, `~/…` or `../…` path, which may name a file anywhere.
func relativeProjectPath(_ path: String) -> String? {
    guard !path.isEmpty, !path.hasPrefix("/"), !path.hasPrefix("~") else { return nil }
    let rel = path.hasPrefix("./") ? String(path.dropFirst(2)) : path
    return rel.hasPrefix("../") || rel == ".." ? nil : rel
}
