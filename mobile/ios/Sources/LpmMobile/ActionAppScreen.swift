import SwiftUI

/// An action's app, opened by a tap on its button in place of running a command:
/// the page the Mac made filling a full-height sheet under a bar with its title,
/// how old its data is, Refresh and Done. It asks again every `refresh` seconds
/// while it's open, and runs the project's actions the page asks for.
struct ActionAppScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let action: Action
    /// Where a terminal the page's run opened goes.
    var onSpawnedTerminal: ((TerminalInfo) -> Void)? = nil

    @State private var showsErrors = false
    @State private var page = PreviewTextHandle()

    private var store: ActionPopupStore { model.actionPopups }
    private var state: ActionPopupState { store.state(project: project, action: action.name, view: .tab) }
    private var refresh: Int { state.content?.refresh ?? 0 }

    private var title: String {
        if let title = action.app?.title, !title.isEmpty { return title }
        return action.label
    }

    var body: some View {
        NavigationStack {
            ActionPageContent(project: project, action: action, view: .tab, height: nil, title: title,
                              find: page, onFixed: opened)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(.systemGroupedBackground))
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        ActionPageHeading(title: title, updatedAt: state.content?.updatedAt)
                    }
                    ToolbarItem(placement: .topBarLeading) {
                        ActionPageRefreshButton(state: state) {
                            store.reload(project: project, action: action.name, view: .tab)
                        }
                    }
                    if page.attached {
                        ToolbarItem(placement: .topBarLeading) {
                            Button(action: page.find) { Image(systemName: "magnifyingglass") }
                                .accessibilityLabel("Find on Page")
                                .keyboardShortcut("f", modifiers: .command)
                        }
                    }
                    if state.content != nil, !state.errors.isEmpty {
                        ToolbarItem(placement: .topBarTrailing) { errorsButton }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }.fontWeight(.semibold)
                    }
                }
        }
        .actionPageRuns(project: project, onSpawnedTerminal: onSpawnedTerminal)
        .sheet(isPresented: $showsErrors) {
            ActionPageErrorsSheet(project: project, title: title, action: action.name, list: state.errors, onClear: {
                store.clearErrors(project: project, action: action.name, view: .tab)
            }, onSpawned: opened)
                .environment(model)
        }
        .onChange(of: state.errors.isEmpty) { _, empty in
            if empty { showsErrors = false }
        }
        .presentationDetents([.large])
        .onAppear { store.open(project: project, action: action, view: .tab) }
        .onDisappear { store.close(project: project, action: action.name, view: .tab) }
        .task(id: refresh) {
            guard refresh > 0 else { return }
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: UInt64(refresh) * 1_000_000_000)
                if Task.isCancelled { return }
                store.tick(project: project, action: action.name, view: .tab)
            }
        }
    }

    private var errorsButton: some View {
        Button { showsErrors = true } label: {
            HStack(spacing: 4) {
                Image(systemName: "exclamationmark.circle")
                Text(String(state.errors.errors.count)).monospacedDigit()
            }
            .font(.subheadline.weight(.medium))
        }
        .tint(.red)
        .accessibilityLabel(state.errors.label)
    }

    /// The tab a fix opened: this screen goes and the terminal shows.
    private var opened: ((TerminalInfo) -> Void)? {
        onSpawnedTerminal.map { open in { terminal in
            showsErrors = false
            dismiss()
            open(terminal)
        } }
    }
}
