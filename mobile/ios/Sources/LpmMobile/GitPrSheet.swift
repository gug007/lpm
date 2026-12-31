import SwiftUI

/// The create-pull-request sheet: editable title + body with an AI "generate"
/// helper, and a Create action. Creating pushes first, so it can take a while; on
/// success the PR's URL is shown with an Open button. Presentable from both the
/// review screen and the project screen's Git menu.
struct GitPrSheet: View {
    @Environment(AppModel.self) private var model
    let project: Project
    var onSpawnedTerminal: ((TerminalInfo) -> Void)?
    @Environment(\.dismiss) private var dismiss

    @State private var title = ""
    @State private var body_ = ""
    @State private var createdURL: String?
    @State private var closeIssue = true
    @State private var asDraft = false
    @State private var merge = CreatedMerge()
    @State private var showCommit = false
    /// When the text brought back on opening was written, while it's still there.
    @State private var restoredAt: Date?
    /// The branch the text is for, once its draft was read.
    @State private var branch: String?

    /// The issue the branch was started from, which the pull request closes.
    private var issue: Int? { model.git.snapshots[name]?.issue }
    private var name: String { project.name }
    private var generating: Bool { model.git.generatingPr.contains(name) }
    private var creating: Bool { model.git.creatingPr.contains(name) }
    private var canCreate: Bool {
        !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !creating && !generating
    }

    var body: some View {
        NavigationStack {
            Group {
                if let url = createdURL {
                    createdView(url)
                } else {
                    form
                }
            }
            .navigationTitle("Pull Request")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(createdURL == nil ? "Cancel" : "Done") { dismiss() }
                }
                if createdURL == nil {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(action: create) {
                            if creating {
                                ProgressView().controlSize(.small)
                            } else {
                                Text("Create").fontWeight(.semibold)
                            }
                        }
                        .disabled(!canCreate)
                    }
                }
            }
            .onChange(of: model.git.prDraft[name]) { _, draft in
                if let draft {
                    title = draft.title
                    body_ = draft.body
                    model.git.consumePrDraft(name)
                }
            }
            .onChange(of: model.git.createdPrURL[name]) { _, url in
                if let url {
                    createdURL = url
                    model.git.consumeCreatedPrURL(name)
                    if let branch { PrDrafts.shared.clear(place(branch)) }
                    restoredAt = nil
                }
            }
            .onChange(of: model.git.snapshots[name]?.branch, initial: true) { _, now in restore(now) }
            .onChange(of: [title, body_]) { _, text in
                guard createdURL == nil, let branch else { return }
                PrDrafts.shared.save(place(branch), title: text[0], body: text[1])
                if !hasText { restoredAt = nil }
            }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { model.git.prError[name] != nil },
                                     set: { if !$0 { model.git.prError[name] = nil } })
            ) {
                Button("OK", role: .cancel) { model.git.prError[name] = nil }
            } message: {
                Text(model.git.prError[name] ?? "")
            }
        }
        .closesOnSwitch(name, isActive: !merge.showChecks)
        .followsCreatedMerge($merge, project: project, url: createdURL ?? "", onSpawnedTerminal: onSpawnedTerminal)
        .commitSheet(isPresented: $showCommit, project: name, isActive: createdURL == nil, onSpawnedTerminal: openedFix)
        .onAppear {
            model.git.follow(name)
            asDraft = draftChoice.on
        }
        .onDisappear { model.git.unfollow(name) }
    }

    /// The tab a stopped commit's Fix with … opens goes in front of both sheets.
    private var openedFix: ((TerminalInfo) -> Void)? { dismiss.then(onSpawnedTerminal) }

    private var hasText: Bool { !(title + body_).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    private var draftChoice: PrAsDraft { PrAsDraft(mac: model.activeMacId, project: name) }

    private func place(_ branch: String) -> String {
        PrDrafts.place(mac: model.activeMacId, project: name, branch: branch)
    }

    /// What was being written for the branch comes back once the Mac says which it is, and
    /// never over what's typed.
    private func restore(_ now: String?) {
        guard createdURL == nil, let now, !now.isEmpty, now != branch else { return }
        branch = now
        guard !hasText, let kept = PrDrafts.shared.draft(place(now)) else { return }
        (title, body_, restoredAt) = (kept.title, kept.body, kept.savedAt)
    }

    private func clearDraft() {
        (title, body_, restoredAt) = ("", "", nil)
    }

    private var form: some View {
        Form {
            PrUncommittedNote(count: model.git.snapshots[name]?.files.count ?? 0, disabled: creating) {
                showCommit = true
            }
            Section {
                TextField("Title", text: $title, axis: .vertical)
                    .lineLimit(1...3)
            } header: {
                Text("Title")
            }
            Section {
                TextField("Description", text: $body_, axis: .vertical)
                    .lineLimit(4...16)
            } header: {
                Text("Description")
            } footer: {
                if let restoredAt {
                    HStack(spacing: 6) {
                        Text("Draft from \(relativeAgo(Int(restoredAt.timeIntervalSince1970)))")
                        Text("·").accessibilityHidden(true)
                        Button("Clear", action: clearDraft)
                            .font(.footnote.weight(.semibold))
                            .disabled(creating)
                    }
                }
            }
            Section {
                Toggle("Create as a draft", isOn: $asDraft).disabled(creating)
                if let issue { Toggle("Close #\(String(issue)) on merge", isOn: $closeIssue) }
            } footer: {
                if let issue { Text("Adds “Closes #\(String(issue))” to the description.") }
            }
            if let limit = model.git.prLimit[name] {
                AILimitSection(reply: limit, projectName: name, busy: generating,
                               retry: { model.git.genPr(name, retry: $0) },
                               dismiss: { model.git.prLimit[name] = nil })
            }
            Section {
                Button {
                    model.git.genPr(name)
                } label: {
                    HStack(spacing: 8) {
                        if generating {
                            ProgressView().controlSize(.small)
                        } else {
                            Image(systemName: "sparkles")
                        }
                        Text(generating ? "Generating…" : "Generate with AI")
                    }
                }
                .disabled(generating)
            } footer: {
                if let retried = model.git.prRetried[name] {
                    Text("\(retried.text). Creating a pull request pushes your branch first, so it can take a moment.")
                } else {
                    Text("Creating a pull request pushes your branch first, so it can take a moment.")
                }
            }
        }
    }

    private func createdView(_ url: String) -> some View {
        List {
            Section {
                VStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.system(size: 40))
                        .foregroundStyle(.green)
                    Text(asDraft ? "Draft pull request created" : "Pull request created")
                        .font(.headline)
                    Text(url)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .textSelection(.enabled)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                if let link = URL(string: url) {
                    Link(destination: link) {
                        Label("Open in Safari", systemImage: "safari")
                    }
                }
            }
            GitCreatedMergeSections(project: project, url: url, state: $merge)
        }
    }

    private func create() {
        draftChoice.remember(asDraft)
        model.git.createPr(name,
                          title: title.trimmingCharacters(in: .whitespacesAndNewlines),
                          body: body_,
                          draft: asDraft,
                          closeIssue: issue == nil ? nil : closeIssue)
    }
}
