import SwiftUI

/// The full message-history surface: a paged, searchable list of sent prompts and
/// drafts with favorites and folders: this project's first, every project's a tap
/// away. Tapping a row adds it to the composer; the row's arrow sends it straight
/// to the terminal. Backed by the keyset-paginated `historyQuery` (60 rows/page,
/// infinite scroll).
struct HistoryScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    let project: String
    /// A prompt's words, and its id when it's a saved draft.
    let onLoad: (String, String?) -> Void
    let onSendNow: (String, String?) -> Void

    enum Filter: Equatable {
        case all, favorites, drafts, folder(String)
    }

    @State private var filter: Filter
    @State private var allProjects = false
    @State private var search = ""
    @State private var creatingFolder = false
    @State private var newFolderName = ""
    @State private var renamingFolder: HistoryFolder?
    @State private var folderName = ""
    @State private var movingItem: HistoryItem?

    init(project: String, initialFilter: Filter = .all, onLoad: @escaping (String, String?) -> Void,
         onSendNow: @escaping (String, String?) -> Void) {
        self.project = project
        self.onLoad = onLoad
        self.onSendNow = onSendNow
        _filter = State(initialValue: initialFilter)
        _allProjects = State(initialValue: project.isEmpty)
    }

    private var projectTitle: String {
        let label = model.projects.first { $0.name == project }?.label ?? ""
        return label.isEmpty ? project : label
    }

    /// The "Drafts" chip has no server-side flag, so it filters the unscoped query
    /// client-side; every other filter is a server parameter.
    private var items: [HistoryItem] {
        filter == .drafts ? model.historyItems.filter(\.isDraft) : model.historyItems
    }

    var body: some View {
        NavigationStack {
            Group {
                // Only declare "empty" once the server has no more pages — a page
                // with zero matching rows (e.g. a Drafts page of all sent messages)
                // must keep paging, not show the empty state.
                if items.isEmpty && !stillPaging {
                    emptyState
                } else {
                    list
                }
            }
            .navigationTitle("History")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
            }
            .safeAreaInset(edge: .top, spacing: 0) { filterBar }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                @Bindable var deletes = model.historyDeletes
                SwiftUI.Color.clear
                    .frame(height: 0)
                    .composerToast($deletes.toast) { _ in deletes.undo() }
            }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always),
                        prompt: allProjects ? "Search" : "Search \(projectTitle)")
        }
        .preferredColorScheme(.dark)
        .onAppear { model.loadHistoryFolders() }
        .onDisappear { model.historyScreenDidClose() }
        .onChange(of: filter) { _, _ in reload() }
        .onChange(of: allProjects) { _, _ in reload() }
        .task(id: search) {
            // Fires on appear and on each search change; debounce typing before
            // re-querying (this is the initial load too).
            try? await Task.sleep(nanoseconds: 300_000_000)
            reload()
        }
        .alert("New folder", isPresented: $creatingFolder) {
            TextField("Folder name", text: $newFolderName)
            Button("Create") {
                let name = newFolderName.trimmingCharacters(in: .whitespacesAndNewlines)
                if !name.isEmpty { model.historyCreateFolder(name) }
                newFolderName = ""
            }
            Button("Cancel", role: .cancel) { newFolderName = "" }
        }
        .alert("Rename folder", isPresented: Binding(
            get: { renamingFolder != nil }, set: { if !$0 { renamingFolder = nil } }), presenting: renamingFolder) { folder in
            TextField("Folder name", text: $folderName)
            Button("Rename") { model.historyRenameFolder(folder.id, to: folderName) }
            Button("Cancel", role: .cancel) {}
        }
        .confirmationDialog("Move to folder", isPresented: Binding(
            get: { movingItem != nil }, set: { if !$0 { movingItem = nil } }),
            titleVisibility: .visible, presenting: movingItem) { item in
            ForEach(model.historyFolders) { folder in
                Button(folder.name) { model.historySetFolder(item.id, folder: folder.id); movingItem = nil }
            }
            if item.folder != nil {
                Button("Remove from folder") { model.historySetFolder(item.id, folder: nil); movingItem = nil }
            }
            Button("New folder…") { movingItem = nil; creatingFolder = true }
            Button("Cancel", role: .cancel) { movingItem = nil }
        }
    }

    private var list: some View {
        List {
            ForEach(items) { item in
                HStack(spacing: 10) {
                    HistoryRowView(item: item, relativeTime: relativeTime(item.timestamp), search: searched,
                                   showProject: allProjects)
                        .contentShape(Rectangle())
                        .onTapGesture { load(item) }
                    Button { sendNow(item) } label: {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.system(size: 28))
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(SwiftUI.Color.black, SwiftUI.Color.white)
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.borderless)
                    .accessibilityLabel("Send now")
                }
                .swipeActions(edge: .leading) {
                    Button {
                        model.historyToggleFavorite(item.id)
                    } label: {
                        Label(item.favorite ? "Unfavorite" : "Favorite",
                              systemImage: item.favorite ? "star.slash" : "star")
                    }
                    .tint(.yellow)
                }
                .swipeActions(edge: .trailing) {
                    Button(role: .destructive) { model.historyDelete(item.id) } label: {
                        Label("Delete", systemImage: "trash")
                    }
                    // Folders are each computer's own.
                    if !item.isFromOtherComputer {
                        Button { movingItem = item } label: {
                            Label("Folder", systemImage: "folder")
                        }
                        .tint(.indigo)
                    }
                }
                .contextMenu {
                    Button { sendNow(item) } label: {
                        Label("Send now", systemImage: "paperplane")
                    }
                    Button { load(item) } label: {
                        Label("Add to Composer", systemImage: "square.and.pencil")
                    }
                    Button { UIPasteboard.general.string = displayText(item) } label: {
                        Label("Copy", systemImage: "doc.on.doc")
                    }
                    Button { model.historyToggleFavorite(item.id) } label: {
                        Label(item.favorite ? "Unfavorite" : "Favorite",
                              systemImage: item.favorite ? "star.slash" : "star")
                    }
                    if !item.isFromOtherComputer {
                        Button { movingItem = item } label: { Label("Move to folder", systemImage: "folder") }
                    }
                    Button(role: .destructive) { model.historyDelete(item.id) } label: {
                        Label("Delete", systemImage: "trash")
                    }
                }
            }
            // Pagination sentinel — driven by the RAW page count, not the filtered
            // rows, so a page with no matching rows still loads the next one.
            if stillPaging {
                HStack { Spacer(); ProgressView(); Spacer() }
                    .listRowSeparator(.hidden)
                    .onAppear { model.loadHistoryMore() }
            }
        }
        .listStyle(.plain)
        // Chain through pages that yield no visible rows (e.g. Drafts filter over a
        // page of all-sent messages) until something shows or the server runs out.
        .onChange(of: model.historyItems.count) { _, _ in maybeAutoPage() }
        .onChange(of: model.historyHasMore) { _, _ in maybeAutoPage() }
    }

    /// More pages may still arrive from the server.
    private var stillPaging: Bool {
        model.historyLoading || model.historyLoadingMore || model.historyHasMore
    }

    /// When the filtered list is empty but the server has more, keep paging — the
    /// footer sentinel only fires when visible, which an empty list can't guarantee.
    private func maybeAutoPage() {
        if items.isEmpty, model.historyHasMore, !model.historyLoading, !model.historyLoadingMore {
            model.loadHistoryMore()
        }
    }

    private var filterBar: some View {
        VStack(spacing: 0) {
            if !project.isEmpty {
                Picker("Prompts from", selection: $allProjects) {
                    Text(projectTitle).tag(false)
                    Text("All projects").tag(true)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 12)
                .padding(.top, 8)
            }
            chips
        }
        .background(.ultraThinMaterial)
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip("All", active: filter == .all) { filter = .all }
                chip("Favorites", systemImage: "star.fill", active: filter == .favorites) { filter = .favorites }
                chip("Drafts", systemImage: "pencil", active: filter == .drafts) { filter = .drafts }
                ForEach(model.historyFolders) { folder in
                    chip(folder.name, systemImage: "folder", active: filter == .folder(folder.id)) {
                        filter = .folder(folder.id)
                    }
                    .contextMenu {
                        if model.canRenameHistoryFolder {
                            Button {
                                folderName = folder.name
                                renamingFolder = folder
                            } label: { Label("Rename", systemImage: "pencil") }
                        }
                        Button(role: .destructive) {
                            if filter == .folder(folder.id) { filter = .all }
                            model.historyDeleteFolder(folder.id)
                        } label: { Label("Delete folder", systemImage: "trash") }
                    }
                }
                Button { creatingFolder = true } label: {
                    Image(systemName: "folder.badge.plus").font(.system(size: 13, weight: .semibold))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("New folder")
                .foregroundStyle(.secondary)
                .padding(.horizontal, 6)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
        }
    }

    private func chip(_ label: String, systemImage: String? = nil, active: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            HStack(spacing: 4) {
                if let systemImage { Image(systemName: systemImage).font(.system(size: 11)) }
                Text(label).font(.system(size: 13, weight: .medium))
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(active ? SwiftUI.Color.accentColor : SwiftUI.Color.white.opacity(0.08))
            .foregroundStyle(active ? SwiftUI.Color.white : SwiftUI.Color.primary)
            .clipShape(Capsule())
        }
        .buttonStyle(.plain)
    }

    private var emptyState: some View {
        Group {
            if model.historyLoading {
                ProgressView()
            } else if !searched.isEmpty {
                HistoryNoMatches(search: searched, inProject: !allProjects,
                                 elsewhere: model.historyElsewhere.flatMap { $0.search == searched ? $0 : nil },
                                 onShowAll: { allProjects = true })
            } else {
                ContentUnavailableView("No messages", systemImage: "clock",
                                       description: Text("Prompts you send and drafts you save appear here."))
            }
        }
    }

    private var searched: String { search.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func reload() {
        var query = HistoryQuery(project: allProjects ? nil : project, search: searched)
        switch filter {
        case .all: break
        case .drafts: query.draftsOnly = true
        case .favorites: query.favoritesOnly = true
        case .folder(let id): query.folder = id
        }
        model.loadHistoryFirst(query)
    }

    private func load(_ item: HistoryItem) {
        onLoad(displayText(item), item.isDraft ? item.id : nil)
        dismiss()
    }

    private func sendNow(_ item: HistoryItem) {
        onSendNow(displayText(item), item.isDraft ? item.id : nil)
        dismiss()
    }

    /// The text to load/send: the message plus any image paths it carries appended.
    private func displayText(_ item: HistoryItem) -> String {
        guard !item.images.isEmpty else { return item.text }
        let paths = item.images.values.sorted().joined(separator: " ")
        let base = item.text.trimmingCharacters(in: .whitespacesAndNewlines)
        return base.isEmpty ? paths : item.text + (item.text.hasSuffix(" ") ? "" : " ") + paths
    }

    private static let relativeFormatter: RelativeDateTimeFormatter = {
        let f = RelativeDateTimeFormatter()
        f.unitsStyle = .abbreviated
        return f
    }()

    private func relativeTime(_ millis: Int) -> String {
        guard millis > 0 else { return "" }
        let date = Date(timeIntervalSince1970: Double(millis) / 1000)
        return Self.relativeFormatter.localizedString(for: date, relativeTo: Date())
    }
}

private struct HistoryRowView: View {
    @Environment(AppModel.self) private var model
    let item: HistoryItem
    let relativeTime: String
    let search: String
    var showProject = true

    private var words: Text {
        if item.text.isEmpty { return Text("(empty)") }
        return search.isEmpty ? Text(item.text) : Text(HistoryExcerpt(item.text, search: search).attributed)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            words
                .font(.system(size: 15))
                .foregroundStyle(.primary)
                .lineLimit(3)
            HStack(spacing: 6) {
                if item.isDraft {
                    Text("Draft")
                        .font(.system(size: 10, weight: .bold))
                        .padding(.horizontal, 5).padding(.vertical, 1)
                        .background(SwiftUI.Color.orange.opacity(0.18))
                        .foregroundStyle(.orange)
                        .clipShape(Capsule())
                }
                let project = item.isFromOtherComputer ? item.project : model.projectLabel(item.project)
                let source = [item.machineName ?? "", showProject ? project : "",
                              item.sends > 1 ? "sent \(item.sends) times" : ""].filter { !$0.isEmpty }
                if !source.isEmpty {
                    Text(source.joined(separator: " · "))
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                Spacer(minLength: 4)
                if item.favorite {
                    Image(systemName: "star.fill").font(.system(size: 10)).foregroundStyle(.yellow)
                }
                if !relativeTime.isEmpty {
                    Text(relativeTime).font(.system(size: 11)).foregroundStyle(.tertiary)
                }
            }
        }
        .padding(.vertical, 3)
    }
}
