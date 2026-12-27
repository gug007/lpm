import SwiftUI

/// The configuration layer being edited. Each maps to a distinct file on the Mac.
private enum ConfigLayer: String, CaseIterable, Identifiable {
    case project, repo, global
    var id: String { rawValue }
    var title: String {
        switch self {
        case .project: return "This Project"
        case .repo: return "Shared"
        case .global: return "All Projects"
        }
    }
}

/// A raw text editor for a project's configuration file across its layers. Unlike
/// the structured editors this writes the exact text the user typed, so comments
/// and formatting are preserved (see AppModel.saveConfig). The "Shared" layer is
/// unavailable for projects that live on another machine or outside a git repo;
/// selecting it then shows an explanatory message instead of an editor.
struct YamlConfigEditorSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    let project: Project

    @State private var projectName = ""
    @State private var layer: ConfigLayer
    @State private var editedText = ""
    @State private var originalText = ""
    @State private var loaded = false
    @State private var pendingToken: Int?
    @State private var discarding = false
    /// The file waiting for its turn while the edits to this one are asked about.
    @State private var nextLayer: ConfigLayer?
    /// An empty shared file was started, from nothing or from the person's own setup.
    @State private var sharedOpened = false
    @State private var leftOutText: String?

    /// `shared` opens the repo's own .lpm.yml.
    init(project: Project, shared: Bool = false) {
        self.project = project
        _layer = State(initialValue: shared ? .repo : .project)
    }

    private var dirty: Bool { loaded && model.configAvailable && editedText != originalText }

    private var startingShared: Bool {
        layer == .repo && loaded && !sharedOpened && [originalText, editedText].allSatisfy(\.isBlank)
    }

    private var canSave: Bool {
        dirty && !model.configTextLoading && !model.configMutationInFlight
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Configuration", selection: pickedLayer) {
                    ForEach(ConfigLayer.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding()

                Divider()

                content
            }
            .navigationTitle("Edit Configuration File")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { cancel() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if model.configMutationInFlight {
                        ProgressView()
                    } else {
                        Button("Save") { submit() }
                            .fontWeight(.semibold)
                            .disabled(!canSave)
                    }
                }
            }
        }
        .keepsUnsaved(dirty, busy: model.configMutationInFlight, asking: $discarding, onDiscard: discard)
        .onAppear {
            if projectName.isEmpty { projectName = project.name }
            load()
        }
        .onChange(of: layer) { _, _ in load() }
        .onChange(of: model.configText == nil) { _, _ in applyLoadedIfReady() }
        .onChange(of: model.configTextLoading) { _, _ in applyLoadedIfReady() }
        .onChange(of: model.configMutationDoneToken) { _, token in
            guard let pending = pendingToken, token > pending else { return }
            if let saved = model.configSavedName, !saved.isEmpty { projectName = saved }
            Haptics.success()
            dismiss()
        }
        .alert("Couldn't save configuration", isPresented: mutationErrorPresented) {
            Button("OK", role: .cancel) { model.configMutationError = nil }
        } message: {
            Text(model.configMutationError ?? "")
        }
    }

    @ViewBuilder private var content: some View {
        if model.configTextLoading {
            ProgressView("Loading…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.configTextError {
            infoState(systemImage: "exclamationmark.triangle",
                      title: "Couldn't load configuration",
                      message: error,
                      onRetry: { load() })
        } else if !model.configAvailable {
            infoState(systemImage: "lock",
                      title: "Not available for this project",
                      message: "This configuration can't be edited from here.")
        } else if startingShared {
            SharedConfigEmptyView(start: model.configShared) { setup in
                Haptics.tap()
                editedText = setup.yaml
                leftOutText = setup.leftOutText
                sharedOpened = true
            } onStartEmpty: {
                sharedOpened = true
            }
        } else {
            editor
        }
    }

    private var editor: some View {
        VStack(alignment: .leading, spacing: 0) {
            if dirty {
                Text("Unsaved changes")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal)
                    .padding(.top, 8)
            }
            if dirty, let leftOutText {
                SharedLeftOutNote(text: leftOutText) { self.leftOutText = nil }
            }
            CodeEditorTextView(text: $editedText)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func infoState(systemImage: String, title: String, message: String,
                           onRetry: (() -> Void)? = nil) -> some View {
        VStack(spacing: 12) {
            Image(systemName: systemImage)
                .font(.largeTitle)
                .foregroundStyle(.secondary)
            Text(title).font(.headline)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            if let onRetry {
                Button("Try Again", action: onRetry)
                    .buttonStyle(.bordered)
            }
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var mutationErrorPresented: Binding<Bool> {
        Binding(get: { model.configMutationError != nil },
                set: { if !$0 { model.configMutationError = nil } })
    }

    private var pickedLayer: Binding<ConfigLayer> {
        Binding { layer } set: { next in
            guard next != layer else { return }
            if dirty { ask(before: next) } else { layer = next }
        }
    }

    private func cancel() {
        if dirty, !model.configMutationInFlight { ask(before: nil) } else { dismiss() }
    }

    private func ask(before next: ConfigLayer?) {
        nextLayer = next
        discarding = true
    }

    private func discard() {
        if let nextLayer { layer = nextLayer } else { dismiss() }
    }

    private func load() {
        loaded = false
        sharedOpened = false
        leftOutText = nil
        model.readConfig(project: projectName, layer: layer.rawValue)
    }

    private func applyLoadedIfReady() {
        guard !loaded, !model.configTextLoading, let text = model.configText else { return }
        editedText = text
        originalText = text
        loaded = true
    }

    private func submit() {
        guard canSave else { return }
        Haptics.tap()
        pendingToken = model.configMutationDoneToken
        model.saveConfig(project: projectName, layer: layer.rawValue, content: editedText)
    }
}

private extension String {
    var isBlank: Bool { allSatisfy(\.isWhitespace) }
}
