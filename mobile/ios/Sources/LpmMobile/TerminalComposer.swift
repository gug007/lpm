import SwiftUI
import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// The terminal input composer: prompt tabs, an attachment chips row, a multiline
/// compose field, AI rewrite (sparkles) and Send (with a long-press menu), over a
/// row of special keys the soft keyboard can't produce.
///
/// Send routes through `model.submit` → the web view, which wraps the body as a
/// bracketed paste (matching the desktop) so multi-line prompts paste into an agent
/// like Claude Code instead of submitting early. All draft state lives in the
/// per-terminal `ComposerStore`, retained by AppModel, so it survives leaving and
/// re-entering the terminal.
struct TerminalComposer: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var systemColorScheme
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @ObservedObject var store: ComposerStore
    private let onSend: ((String) -> Void)?
    private let terminalTools: Bool
    private let disabled: Bool
    private let placeholder: String
    /// The terminal theme background, so the composer ground matches the terminal
    /// it sits under (used only in terminal-tools mode).
    private let terminalBackground: SwiftUI.Color
    /// Its colors in terminal-tools mode: the terminal's dark, or a light
    /// conversation's.
    private let scheme: ColorScheme
    /// How tall the composer can grow over what's above it, for a long prompt.
    private let fullHeight: CGFloat
    /// An agent tab's view, for the key bar to switch; nil when it has only its terminal.
    private let viewMode: Binding<TerminalViewMode>?

    init(store: ComposerStore, onSend: ((String) -> Void)? = nil,
         terminalTools: Bool = true, disabled: Bool = false, placeholder: String = "Message",
         terminalBackground: SwiftUI.Color = .black, scheme: ColorScheme = .dark, fullHeight: CGFloat = 0,
         viewMode: Binding<TerminalViewMode>? = nil) {
        _store = ObservedObject(wrappedValue: store)
        self.onSend = onSend
        self.terminalTools = terminalTools
        self.disabled = disabled
        self.placeholder = placeholder
        self.terminalBackground = terminalBackground
        self.scheme = scheme
        self.fullHeight = fullHeight
        self.viewMode = viewMode
    }

    @State private var isFull = false
    @State private var restingHeight: CGFloat = 0
    @State private var fullFieldHeight: CGFloat = 0
    @State private var showPhotoPicker = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showCamera = false
    @State private var showFiles = false
    @State private var showHistory = false
    @State private var historyStart: HistoryScreen.Filter = .all
    @State private var showMemory = false
    @State private var showActions = false
    @State private var showTodos = false
    @State private var editingKeys = false
    @State private var showCommands = false
    @State private var commandDraft: LpmCommandDraft?
    @State private var expandingCommand = false
    @State private var showRewriteHint = false
    @State private var firstCopy: FirstCopy?
    @State private var toast: ComposerToast?
    @State private var pendingLog: PendingLog?
    @State private var resend: ComposerResend?
    // Memoized @-mention results: the expensive filter over the (unbounded) source
    // arrays runs once per mention-fragment change into these, instead of ~6× per
    // keystroke via the menu args / animation values.
    @State private var cachedMentionFiles: [MentionEntry] = []
    @State private var cachedBranches: [GitBranch] = []
    @State private var cachedServices: [ServiceInfo] = []
    @State private var cachedComputers: [MentionComputer] = []
    @State private var cachedAgents: [MentionAgent] = []
    @State private var cachedIssues: [RepoIssue] = []
    @State private var cachedNotes: [MentionNote] = []
    // Pill wrap-detection and field sizing: measured pill width plus the probe's
    // text heights at both layout widths and the single-line reference.
    @State private var containerWidth: CGFloat = 0
    @State private var measuredTextHeight: CGFloat = 0
    @State private var expandedTextHeight: CGFloat = 0
    @State private var singleLineHeight: CGFloat = 0
    @State private var gaugeShown = false
    @FocusState private var focused: Bool

    /// One of the sheets this opens is up.
    private var covered: Bool {
        showHistory || showMemory || showTodos || showActions || showCommands || editingKeys
            || store.showVariants || commandDraft != nil || firstCopy != nil
    }

    private var termId: String { store.termId }
    private var project: String { store.project }
    /// The AI CLI this terminal runs, as the Mac detected it — it decides whether a
    /// memory invocation is a slash command or a skill mention.
    private var terminalCli: String {
        model.terminals[project]?.first { $0.id == termId }?.cli ?? ""
    }
    private var memoryAvailable: Bool { terminalTools && !sshProject }
    /// While the agent works, Send's menu can have a prompt wait on the Mac for it
    /// to finish; Send itself puts it into the turn, as the terminal does.
    private var canQueue: Bool { onSend == nil && terminalTools && model.promptQueues(termId, project: project) }
    /// Send takes the chat to its end; its menu can leave the reader where they are.
    private var canStay: Bool {
        onSend == nil && viewMode?.wrappedValue == .conversation && askTarget == nil && editing == nil && !expandingCommand
    }
    private var queuedHere: [QueuedPrompt] {
        let tab = model.terminals[project]?.first { $0.id == termId }?.tabKey ?? termId
        return model.queued.items(project: project, tabKey: tab)
    }
    private var sshProject: Bool { model.projects.first { $0.name == project }?.isRemote ?? false }
    /// The user's lpm commands run here: an agent terminal on a Mac that keeps them.
    private var lpmCommandsOn: Bool {
        terminalTools && !terminalCli.isEmpty && model.lpmCommandsAvailable
    }

    // MARK: answers other than text

    /// The answers other than text this terminal's agent can make.
    private var answerOffers: [AnswerKind: AnswerOffer] {
        guard terminalTools else { return [:] }
        return [
            .video: AnswerOffer.video(cli: terminalCli, commands: model.slashCommands[termId] ?? []),
            .image: AnswerOffer.image(cli: terminalCli, sshProject: sshProject),
        ].compactMapValues { $0 }
    }
    /// What the next prompt asks the agent for instead of a text answer.
    private var answerKind: AnswerKind? {
        guard askTarget == nil, let picked = store.answer, let offer = answerOffers[picked],
              offer.offReason == nil else { return nil }
        return picked
    }
    private var answerOn: Bool { answerKind != nil }
    /// What the Mac starts a new video with.
    private var videoQuality: VideoQuality { model.videoQuality ?? .normal }
    /// The agent's question this message box writes the answer for (AskAnswer.swift).
    private var askTarget: AskAnswerTarget? { model.agentDialogs.answers.targets[termId] }

    /// The yes and no the message can go with; nil unless it was sent while the agent asks.
    private var askChoice: AskChoice? { onSend == nil ? model.agentDialogs.answers.choices[termId] : nil }
    /// The sent prompt Send takes the place of; an answer being written comes first.
    private var editing: ComposerEditing? { askTarget == nil ? store.editing : nil }
    /// The desktop's `--accent-violet`, which marks a prompt that comes back as
    /// something other than text.
    private static let answerAccent = ActionTint("violet")?.accent ?? .purple

    private func toggleAnswer(_ kind: AnswerKind) {
        store.answer = store.answer == kind ? nil : kind
    }

    /// Park the invocation at the end of whatever is already typed rather than
    /// replacing it, keeping exactly one space between the two.
    private func joined(_ existing: String, _ invocation: String) -> String {
        let head = existing.trimmingCharacters(in: .whitespacesAndNewlines)
        return head.isEmpty ? invocation : head + " " + invocation
    }
    private var label: String { store.label }

    private var ground: SwiftUI.Color {
        terminalTools ? terminalBackground : SwiftUI.Color(.systemGroupedBackground)
    }
    private var fieldGround: SwiftUI.Color {
        terminalTools ? SwiftUI.Color.primary.opacity(0.08) : SwiftUI.Color(.secondarySystemGroupedBackground)
    }
    private var composerControlColor: SwiftUI.Color { .primary }
    private var colorScheme: ColorScheme { terminalTools ? scheme : systemColorScheme }

    private var cameraAvailable: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    // MARK: slash autocomplete

    // The "/fragment" being typed at the end of the field — anywhere in the prompt,
    // not just at its start. The "/" must follow whitespace or the start (so a path
    // like "src/app" never triggers) and the fragment holds no whitespace. Mirrors
    // the desktop SLASH_TRIGGER, anchored to the caret == end.
    private var slashQuery: String? {
        guard terminalTools else { return nil }
        let text = store.text
        guard let slash = text.lastIndex(of: "/") else { return nil }
        if slash > text.startIndex, !text[text.index(before: slash)].isWhitespace { return nil }
        let frag = text[text.index(after: slash)...]
        if frag.contains(where: { $0.isWhitespace }) { return nil }
        return String(frag)
    }
    private var slashMatches: [SlashCommand] {
        guard let q = slashQuery else { return [] }
        return (model.slashCommands[termId] ?? []).matching(q)
    }
    /// After a fully-typed "/command " (single trailing space), the ghost hint to
    /// draw dimmed after the caret.
    private var slashArgumentHint: String? {
        guard terminalTools else { return nil }
        let text = store.text
        guard text.hasSuffix(" ") else { return nil }
        let head = String(text.dropLast())
        guard let slash = head.lastIndex(of: "/") else { return nil }
        if slash > head.startIndex, !head[head.index(before: slash)].isWhitespace { return nil }
        let name = String(head[head.index(after: slash)...])
        guard !name.isEmpty, !name.contains(where: { $0.isWhitespace }) else { return nil }
        guard let cmd = (model.slashCommands[termId] ?? []).first(where: { $0.name == name }),
              !cmd.argumentHint.isEmpty else { return nil }
        return cmd.argumentHint
    }

    // MARK: @-mentions

    // The "@fragment" being typed at the end of the field. The "@" must follow
    // whitespace or the start; the fragment holds no spaces. Mirrors the desktop
    // MENTION_TRIGGER, anchored to the caret == end.
    private var mentionQuery: String? {
        let text = store.text
        guard let at = text.lastIndex(of: "@") else { return nil }
        if at > text.startIndex, !text[text.index(before: at)].isWhitespace { return nil }
        let frag = text[text.index(after: at)...]
        if frag.contains(where: { $0.isWhitespace || $0 == "@" }) { return nil }
        return String(frag)
    }
    private var mentionActive: Bool { mentionQuery != nil }
    // Derived by partitioning the cached ≤50 result (cheap); source order preserved,
    // Changes before Files — same grouping/ordering as before.
    private var changedMentions: [MentionEntry] { cachedMentionFiles.filter { $0.changed } }
    private var fileMentions: [MentionEntry] { cachedMentionFiles.filter { !$0.changed } }
    private var hasMentionContent: Bool {
        !cachedMentionFiles.isEmpty || !cachedComputers.isEmpty || !cachedIssues.isEmpty || !cachedBranches.isEmpty || !cachedNotes.isEmpty
            || !cachedServices.isEmpty || !cachedAgents.isEmpty
            || (terminalTools && mentionActive)
    }

    /// Recompute the memoized mention results from the current fragment + sources.
    /// Runs on fragment change and when a source array loads — not per keystroke.
    private func recomputeMentions() {
        guard let q = mentionQuery else {
            cachedMentionFiles = []; cachedComputers = []; cachedIssues = []; cachedBranches = []; cachedServices = []
            cachedAgents = []; cachedNotes = []
            return
        }
        let all = model.mentions[project] ?? []
        let hits = q.isEmpty ? all : all.filter { $0.path.localizedCaseInsensitiveContains(q) }
        cachedMentionFiles = Array(hits.prefix(50))
        cachedComputers = mentionComputers.matching(q)
        cachedAgents = mentionAgents.matching(q)
        cachedIssues = repoIssues.matching(q)
        cachedNotes = model.notes.mentions.notes(project, matching: q)
        // Branches only surface once a fragment is typed (desktop behavior).
        if q.isEmpty {
            cachedBranches = []
        } else {
            let allBranches = model.git.branches[project] ?? []
            cachedBranches = Array(allBranches.found(by: q, word: .branches) {
                $0.name.localizedCaseInsensitiveContains(q)
            }.prefix(20))
        }
        let running = (model.services[project] ?? []).filter { $0.running && $0.paneIndex != nil }
        cachedServices = q.isEmpty ? running : running.found(by: q, word: .logs) { $0.name.localizedCaseInsensitiveContains(q) }
    }

    private var sendState: ComposerStore.SendState { store.sendState() }
    private var canSend: Bool {
        guard !disabled else { return false }
        switch sendState {
        case .ready, .droppedFailures: return !store.transforming
        case .empty: return videoIdle || clearsChoice
        case .pending: return false
        }
    }
    /// Sent empty, the message box takes back the own choice it added to the question.
    private var clearsChoice: Bool { askTarget?.clears == true && !store.transforming }

    // MARK: video without a prompt

    /// Video on with nothing typed: Send asks for a recap, and its menu lists
    /// what else a video can be about, as on desktop.
    private var videoIdle: Bool {
        guard answerKind == .video, !disabled, !store.transforming, !stripShown,
              case .empty = sendState else { return false }
        return true
    }

    private var changedFileCount: Int {
        (model.mentions[project] ?? []).filter { $0.changed && !$0.dir }.count
    }

    private var videoSubjects: [VideoSubject] {
        let running = (model.services[project] ?? []).contains { $0.running && !$0.exited }
        let gitRepo = !(model.git.branches[project] ?? []).isEmpty
        return VideoSubject.available(gitRepo: gitRepo, changed: changedFileCount, appRunning: running)
    }

    private func sendVideo(_ subject: VideoSubject) {
        deliver(outgoing(subject.prompt))
    }

    // Stable per-tab summaries for the (Equatable) strip. The active tab's preview
    // is blank so typing into it doesn't invalidate the strip every keystroke.
    private var tabStripItems: [TabStripItem] {
        store.tabs.enumerated().map { index, tab in
            TabStripItem(id: tab.id,
                         preview: index == store.activeIndex ? "" : tab.preview,
                         attachmentCount: tab.attachments.count)
        }
    }

    // MARK: dictation

    private var dictation: DictationStore { model.dictation }
    private var dictationOwner: String { ComposerStore.dictationOwner(termId) }
    private var takeActive: Bool { dictation.isActive(dictationOwner) }
    private var stripShown: Bool { takeActive || dictation.failure(dictationOwner) != nil }
    private var hasText: Bool { !store.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var heardWords: String { dictation.words(dictationOwner) }
    /// What the field reads as: the draft, plus a take's words until Stop adds them to it.
    private var shownText: String { heardWords.isEmpty ? store.text : store.text.addingDictated(heardWords) }
    private var fieldHidden: Bool { stripShown && (!hasText || !heardWords.isEmpty) }
    /// With nothing to send, the mic is the composer's main button, as on desktop.
    /// Keyed off an empty draft, not a disabled Send: Send is also disabled during
    /// an upload, when it has to stay.
    private var micInSendSeat: Bool {
        guard case .empty = sendState, !videoIdle, !clearsChoice else { return false }
        return !disabled && !store.transforming && !stopInSendSeat
    }
    /// The agent is at work and nothing is typed: Stop takes Send's place, as on the
    /// desktop, and Send comes back with the first word, to queue it.
    private var stopInSendSeat: Bool {
        guard case .empty = sendState, !videoIdle, !clearsChoice, !disabled else { return false }
        return agentWorking
    }
    /// With something typed Stop keeps a small seat beside Send: what's being written may
    /// be why the agent should stop.
    private var stopBesideSend: Bool { agentWorking && !stripShown && !stopInSendSeat && !disabled }
    private var agentWorking: Bool { model.agentRow(terminal: termId, project: project)?.state == .working }
    private var stopping: Bool { model.stopping.contains(termId) }
    private var micBesideSend: Bool { !stripShown && !micInSendSeat && !disabled }

    /// The message starts with "!", which this tab's agent runs as a shell command.
    private var shellSign: Bool {
        terminalTools && !store.transforming && answerKind == nil && askTarget == nil
            && ComposerShell.runsAsShell(agent: terminalCli, text: store.text)
    }
    /// Room the one-line field leaves for the shell sign beside its buttons.
    private var shellRoom: CGFloat { shellSign ? ComposerShellSign.width + 8 : 0 }

    /// The conversation whose context gauge sits beside the mic, which gives way to a take
    /// and to the shell sign.
    private var gauged: AnswerSource? {
        guard viewMode?.wrappedValue == .conversation, !stripShown, !shellSign else { return nil }
        return model.conversationSource(terminal: termId, project: project)
    }
    /// Room a one-line message leaves for the gauge, which is only its ring then.
    private var gaugeRoom: CGFloat {
        guard gaugeShown, gauged != nil else { return 0 }
        return shownText.isEmpty ? ComposerContextRing.width : ComposerContextRing.ringWidth
    }

    private func startDictation() {
        let tabId = store.activeTab.id
        dictation.start(owner: dictationOwner, hint: DictationStore.hint(for: project)) { [store] words in
            store.appendDictated(words, tabId: tabId)
        }
    }

    private func key(_ seq: String) { model.typeKey(termId, seq) }

    private func stop() {
        model.stopAgent(AnswerSource(terminal: termId, project: project),
                        inChat: viewMode?.wrappedValue == .conversation)
    }

    /// A command key types its command and runs it, as History's Send Now does; held
    /// ctrl has nothing to go with, so it lets go.
    private func runCommand(_ text: String) {
        if model.ctrlHeld == termId { model.ctrlHeld = nil }
        sendRaw(text)
    }

    var body: some View {
        composerStack
            .frame(height: isFull ? fullHeight : nil, alignment: .bottom)
            .background(ground)
            // Drawn up over the terminal, not taking its rows: losing them would
            // reflow it and resize it on the computer. Rotating can leave less room
            // than it rested in, so the room is the limit.
            .padding(.top, isFull ? min(restingHeight, fullHeight) - fullHeight : 0)
            .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { height in
                if !isFull { restingHeight = height }
            }
            .environment(\.colorScheme, colorScheme)
            .darkKeyboard(terminalTools && scheme == .dark)
            .animation(.easeOut(duration: 0.12), value: slashMatches.count)
            .animation(.easeOut(duration: 0.12), value: hasMentionContent)
            .animation(.easeOut(duration: 0.15), value: store.transforming)
            .animation(.easeOut(duration: 0.15), value: answerOn)
            .animation(.easeOut(duration: 0.15), value: askTarget != nil)
            .animation(.easeOut(duration: 0.15), value: askChoice != nil)
            .animation(.easeOut(duration: 0.15), value: editing)
            .animation(.easeOut(duration: 0.2), value: store.waiting)
            .onAppear {
                if terminalTools {
                    model.loadSlash(termId, project: project)
                    model.loadHistory(project)
                }
                model.loadMentions(project)
                model.loadComposerActions()
                model.loadServices(project)
                model.git.loadBranches(project)
                model.gitExtras.loadIssues(project)
            }
            .onDisappear {
                dictation.leave(dictationOwner)
                store.forgetClosed(except: nil)
            }
            .onChange(of: photoItems) { _, items in if !items.isEmpty { loadPhotos(items) } }
            .onChange(of: model.serviceLogsResult) { _, _ in flushPendingLog() }
            .onChange(of: model.queued.refused) { _, refused in
                guard let refused, refused.terminal == termId else { return }
                store.takeBack(refused.text)
                toast = ComposerToast(text: refused.error)
            }
            // Recompute memoized mentions on fragment change or a source load.
            .onChange(of: mentionQuery) { _, fragment in
                recomputeMentions()
                if let fragment { Task { await model.notes.mentions.read(project, fragment: fragment) } }
            }
            .onChange(of: agentWorking) { _, working in if !working { model.stopping.remove(termId) } }
            .onChange(of: mentionsCount) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: mentionComputers) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: repoIssues) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: noteMentions) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: branchesCount) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: servicesCount) { _, _ in if mentionActive { recomputeMentions() } }
            .onChange(of: mentionAgents) { _, _ in if mentionActive { recomputeMentions() } }
            .photosPicker(isPresented: $showPhotoPicker, selection: $photoItems,
                          maxSelectionCount: 10, matching: .any(of: [.images, .videos]),
                          photoLibrary: .shared())
            .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
                if case .success(let urls) = result { for u in urls { store.addFile(u) } }
            }
            .sheet(isPresented: $showCamera) {
                CameraPicker { image in store.addImage(image) }.ignoresSafeArea()
            }
            .sheet(isPresented: $showHistory) {
                HistoryScreen(project: project, initialFilter: historyStart,
                              onLoad: loadFromHistory,
                              onSendNow: { text, draft in sendRaw(text, draft: draft) })
                    .environment(model)
            }
            .sheet(isPresented: $showMemory) {
                ComposerMemorySheet(project: project, cli: terminalCli) { invocation in
                    store.text = joined(store.text, invocation)
                    focused = true
                }
                .environment(model)
            }
            .sheet(isPresented: $showTodos) { ProjectTodosSheet(project: project).environment(model) }
            .sheet(isPresented: $showActions) {
                ComposerActionsSheet(store: store).environment(model)
            }
            .sheet(isPresented: $store.showVariants, onDismiss: { store.variantsSheetDismissed() }) {
                ComposerVariantsSheet(store: store)
            }
            .sheet(item: $firstCopy) { dupSheet($0) }
            .sheet(isPresented: $editingKeys) { KeyBarEditorSheet() }
            .yieldsKeyboard(while: covered) { store }
            .modifier(ComposerLpmCommands(project: project, menuOpen: lpmCommandsOn && slashQuery != nil,
                                          showCommands: $showCommands, draft: $commandDraft,
                                          reloadMenu: { model.loadSlash(termId, project: project) }))
            .modifier(ComposerNotices(toast: $toast, transformError: $store.transformError,
                                      uploadError: $store.uploadError, onOpenDrafts: { openHistory(.drafts) },
                                      onOpenTodos: { showTodos = true },
                                      onRestore: { store.restoreText($0.text, tabId: $0.tab) },
                                      onReopen: { store.reopenPrompt($0) }))
            .onChange(of: toast) { _, shown in store.forgetClosed(except: shown?.reopens) }
            .modifier(SlowLinkToast(toast: $toast))
            .modifier(TakeBackNotice(terminal: termId, toast: $toast))
            .modifier(ComposerAskAnswerWatch(store: store, words: boxedWords, toast: $toast))
            .modifier(ComposerResendPrompt(resend: $resend, rewind: { plan, code in
                await model.rewind(project: project, terminal: termId, plan: plan, code: code, stop: true)
            }, onRewound: { tab in
                guard let index = store.tabs.firstIndex(where: { $0.id == tab }) else { return }
                store.switchTab(index)
                store.editing = nil
                sendTyped()
            }))
    }

    @ViewBuilder private func dupSheet(_ first: FirstCopy) -> some View {
        if let proj = model.projects.first(where: { $0.name == project }) {
            DuplicateOptionsView(project: proj, defaults: model.duplicateDefaults,
                                 run: first.run) { options in
                model.duplicateProject(proj, options: options.forCopies(of: first.run, in: proj), runsHere: true)
                runHere(first, options.prompt)
            }
        }
    }

    private func runInDuplicates(_ total: Int) {
        let terminal = model.terminals[project]?.first { $0.id == termId }
        firstCopy = FirstCopy(store.activeTab, total: total, terminal: terminal)
        if firstCopy == nil {
            toast = Self.uploading
        }
    }

    private func runHere(_ first: FirstCopy, _ prompt: String) {
        guard store.sendFirstCopy(first, prompt: prompt, send: {
            sendRaw($0, todo: first.tab.todo, draft: first.tab.draft)
        }) else { return }
        putAway()
        if first.lostFile {
            toast = ComposerToast(text: "Some attachments failed to upload and were left out.")
        }
    }

    @ViewBuilder private var composerStack: some View {
        VStack(spacing: 0) {
            if store.transforming {
                transformLockBar
                Divider().opacity(0.5)
            } else if case let matches = slashMatches, !matches.isEmpty {
                SlashMenu(commands: matches, pick: pick,
                          onManage: lpmCommandsOn ? { showCommands = true } : nil,
                          maxHeight: verticalSizeClass == .compact ? 110 : 220)
                Divider().opacity(0.5)
            } else if mentionActive && hasMentionContent {
                ComposerMentionMenu(
                    project: project,
                    changed: changedMentions, computers: cachedComputers, agents: cachedAgents, issues: cachedIssues,
                    files: fileMentions, branches: cachedBranches, notes: cachedNotes, services: cachedServices,
                    pickPath: pickPath, pickPlace: pickPlace, pickAgent: pickAgent, pickIssue: pickIssue, pickBranch: pickBranch, pickNote: pickNote,
                    includeTerminalOutput: terminalTools,
                    pickTerminalOutput: pickTerminalOutput, pickServiceLog: pickServiceLog,
                    previewColorScheme: systemColorScheme)
                Divider().opacity(0.5)
            }
            WaitingPromptsView(store: store)
            QueuedPromptsView(prompts: queuedHere, label: label, terminal: termId, project: project) { prompt in
                model.queued.remove(prompt)
                store.takeBack(prompt.text, todo: prompt.todo, queuedAt: prompt.at, draft: prompt.draft)
            }
            ComposerTabStrip(items: tabStripItems, activeIndex: store.activeIndex,
                             onSwitch: { store.switchTab($0) },
                             onClose: { index in
                                 if let said = store.closePrompt(index) { toast = said }
                             })
                .equatable()
            if askTarget == nil, let openAgent {
                ComposerAgentBanner(agent: openAgent, main: providerMeta(terminalCli).short,
                                    forwards: forwardTo != nil) { model.conversations.openAgent(termId, nil) }
                    .padding(.horizontal, 12)
                    .padding(.top, 8)
            }
            if let askTarget {
                ComposerAskBanner(target: askTarget, canSend: canSend,
                                  onApprove: { sendComposed(approve: true) },
                                  onCancel: { model.agentDialogs.answers.clear(termId) })
                    .padding(.horizontal, 12)
                    .padding(.top, 8)
            }
            if let askChoice {
                ComposerAskChoice(choice: askChoice, canSend: canSend, onPick: { answer(askChoice, with: $0) },
                                  onCancel: { model.agentDialogs.answers.putOff(termId) })
                    .padding(.horizontal, 12)
                    .padding(.top, 8)
            }
            if let editing {
                ComposerEditBanner(editing: editing) { store.cancelEditing() }
                    .padding(.horizontal, 12)
                    .padding(.top, 8)
            }
            ComposerAttachments(attachments: store.attachments,
                                onRetry: { store.retryUpload($0) },
                                onRemove: { store.removeAttachment($0) })
                .equatable()
            if let answerKind {
                ComposerAnswerChip(kind: answerKind, quality: videoQuality, accent: Self.answerAccent) { store.answer = nil }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 14)
                    .padding(.top, 8)
            }
            keysAndInput
        }
    }

    // A phone on its side is short of height, not width, so there the keys share
    // the message field's row and the terminal keeps two more lines. AnyLayout
    // keeps both views' identity across the switch, so rotating mid-message
    // doesn't drop the keyboard.
    private var keysAndInput: some View {
        let sideBySide = terminalTools && verticalSizeClass == .compact
        let layout = sideBySide
            ? AnyLayout(HStackLayout(alignment: .bottom, spacing: 0))
            : AnyLayout(VStackLayout(spacing: 0))
        return layout {
            if terminalTools {
                SpecialKeyBar(key: key, answers: model.answerSource(terminal: termId, project: project),
                              view: viewMode, reply: replies, sendsNow: model.sendsNow(termId),
                              ctrlHeld: model.ctrlHeld == termId, ctrl: { model.toggleCtrl(termId) },
                              command: runCommand, edit: { editingKeys = true })
                    .padding(.bottom, sideBySide ? 8 : 0)
            }
            if !sideBySide {
                Divider().opacity(0.5)
            }
            inputRow
        }
        .fixedSize(horizontal: false, vertical: !isFull)
    }

    // Cheap change-proxies for the observed source dicts, so the mention
    // recompute hooks key off a simple property (not a subscript+coalesce expr).
    private var mentionsCount: Int { model.mentions[project]?.count ?? 0 }
    private var mentionComputers: [MentionComputer] { model.mentionComputers[project] ?? [] }
    private var repoIssues: [RepoIssue] { model.gitExtras.issues[project] ?? [] }
    private var noteMentions: [[MentionNote]?] { [model.notes.mentions.latest[project], model.notes.mentions.found[project]] }
    private var branchesCount: Int { model.git.branches[project]?.count ?? 0 }
    private var servicesCount: Int { model.services[project]?.count ?? 0 }
    // The project's other agents, for this tab's agent to wait on or ask about.
    // An SSH project's agents run where lpm's commands don't reach.
    private var mentionAgents: [MentionAgent] {
        guard terminalTools, !sshProject else { return [] }
        return MentionAgent.list(model.terminals[project] ?? [], own: termId)
    }

    // MARK: input row

    // ChatGPT-style single pill: while the prompt fits one line the controls sit
    // inline (plus · field · send); once it soft-wraps or contains a newline the
    // field spans the pill's full width with the controls dropped to a bottom row.
    private let composerCorner: CGFloat = 24
    /// What the buttons beside Send take from a one-line message.
    private var besideSendRoom: CGFloat {
        CGFloat((micBesideSend ? 1 : 0) + (stopBesideSend ? 1 : 0)) * (36 + DictationGhostMic.gapToSend)
    }

    private var inputRow: some View {
        unifiedField
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .swipeDownDismissesKeyboard(!fieldScrollsText)
    }

    // At its 5-line cap the field scrolls its own text, and a downward swipe
    // there is scrolling back, not closing the keyboard.
    private var fieldScrollsText: Bool {
        isExpanded && singleLineHeight > 0 && expandedTextHeight > singleLineHeight * 4.5
    }

    // One layout for both states — the TextField and buttons are never swapped
    // between branches, so their structural identity is stable and focus (the
    // keyboard) survives the compact ↔ expanded flip. Only paddings animate:
    // compact reserves side gutters that the bottom-aligned button overlays sit in
    // (visually inline); expanded trades them for a reserved bottom row.
    private var unifiedField: some View {
        fieldStack
            .offset(y: oneLineDrop)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.leading, isExpanded ? 6 : 44)
            .padding(.trailing, isExpanded ? 6 + fullToggleSpace
                     : 44 + besideSendRoom + shellRoom + gaugeRoom)
            .padding(.top, isExpanded ? 4 : 0)
            .padding(.bottom, isExpanded ? 40 : 0)
            .overlay(alignment: .bottomLeading) {
                leadingControl
                    .padding(.leading, 6)
                    .padding(.bottom, controlsBottom)
            }
            .overlay(alignment: .bottomTrailing) {
                HStack(spacing: 0) {
                    if let gauged {
                        ComposerContextRing(source: gauged, ringOnly: !isExpanded && !shownText.isEmpty,
                                            shown: { gaugeShown = $0 })
                    }
                    trailingControls
                }
                .padding(.trailing, 6)
                .padding(.bottom, controlsBottom)
            }
            .overlay(alignment: .topTrailing) {
                if showsFullToggle { fullToggle }
            }
            .overlay(alignment: isExpanded ? .bottomTrailing : .trailing) {
                if shellSign && !stripShown {
                    ComposerShellSign()
                        .padding(.trailing, 6 + 36 + besideSendRoom + 8)
                        .padding(.bottom, isExpanded ? 8 : 0)
                }
            }
            .overlay(alignment: .bottom) {
                if stripShown {
                    DictationStrip(store: dictation, owner: dictationOwner, ink: composerControlColor,
                                   onRetry: startDictation)
                        .frame(height: 36)
                        .padding(.horizontal, 46)
                        .padding(.bottom, controlsBottom)
                }
            }
            .background(fieldGround)
            .clipShape(RoundedRectangle(cornerRadius: composerCorner, style: .continuous))
            .overlay {
                if askTarget != nil {
                    RoundedRectangle(cornerRadius: composerCorner, style: .continuous)
                        .strokeBorder(Color.orange, lineWidth: 1)
                } else if answerOn {
                    RoundedRectangle(cornerRadius: composerCorner, style: .continuous)
                        .strokeBorder(Self.answerAccent, lineWidth: 1)
                }
            }
            .shellRing(shellSign, cornerRadius: composerCorner)
            .overlay {
                if store.transforming {
                    ShimmerBorder(cornerRadius: composerCorner)
                        .clipShape(RoundedRectangle(cornerRadius: composerCorner, style: .continuous))
                }
            }
            .background(widthReader)
            .background(measurementProbe)
            .animation(.easeOut(duration: 0.15), value: isExpanded)
    }

    // The wrap decision is made against a FIXED width — the compact field's text
    // width — so expanding (which widens the field) never re-narrows the input that
    // drove the decision, i.e. it can't oscillate at the boundary. A literal newline
    // is trivially multiline; otherwise the hidden probe reports the text height at
    // that fixed width and we compare it to a measured single-line height.
    private var isExpanded: Bool {
        if isFull || (stripShown && (hasText || !heardWords.isEmpty)) { return true }
        if shownText.contains("\n") { return true }
        guard containerWidth > 0, singleLineHeight > 0 else { return false }
        return measuredTextHeight > singleLineHeight + 1
    }

    // One line's controls sit in the pill's middle, however tall larger text makes
    // it; a longer message keeps them on a row of their own under it.
    private var controlsBottom: CGFloat { isExpanded ? 2 : (fieldHeight - 36) / 2 }

    // The field's slack is all under its text, so half of it goes over one line to
    // put it in the pill's middle with the controls.
    private var oneLineDrop: CGFloat {
        isExpanded ? 0 : (fieldHeight - 16 - max(singleLineHeight, 20)) / 2
    }

    // Pill width minus the compact side gutters (44 each: edge inset + a 36pt
    // control + gap, plus the mic's and Stop's room beside Send, the shell sign's and
    // the context gauge's) and the field's own text insets — the width the field's text actually
    // gets in the compact layout.
    private var compactTextWidth: CGFloat {
        max(1, containerWidth - 88 - 16 - besideSendRoom - shellRoom - gaugeRoom)
    }

    // Pill width minus the expanded horizontal padding (6 each side) and the
    // field's text insets — the text width in the expanded layout.
    private var expandedTextWidth: CGFloat {
        max(1, containerWidth - 12 - 16 - fullToggleSpace)
    }

    // The expand button sits in the field's top corner once the text reaches a
    // third row, and the text keeps clear of it.
    private var showsFullToggle: Bool {
        guard fullHeight > 0 else { return false }
        return isFull || (isExpanded && singleLineHeight > 0 && expandedTextHeight > singleLineHeight * 2.5)
    }

    private var fullToggleSpace: CGFloat { showsFullToggle ? 30 : 0 }

    private var fullLineLimit: Int {
        let line = max(singleLineHeight, 20)
        return max(1, Int((fullFieldHeight - 16) / line))
    }

    private var fullToggle: some View {
        Button {
            withAnimation(.easeOut(duration: 0.2)) { isFull.toggle() }
        } label: {
            Image(systemName: isFull ? "chevron.down" : "viewfinder")
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(composerControlColor.opacity(0.7))
                .frame(width: 32, height: 32)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isFull ? "Collapse" : "Expand")
        .padding(.top, 4)
        .padding(.trailing, 4)
    }

    // The vertical-axis TextField (UITextView-backed) doesn't re-measure its
    // intrinsic height on a width-only change, so the flip would keep a stale
    // height until the next edit. The field height is therefore driven from the
    // probe: one line when compact, the expanded-width text height (probe-capped
    // at 5 lines) when expanded. 16 = vertical insets; +2 slack so a probe vs.
    // UITextView metric mismatch can't clip the last line.
    private var fieldHeight: CGFloat {
        let line = max(singleLineHeight, 20)
        let text = isExpanded ? max(expandedTextHeight, line) : line
        return ceil(text) + 16 + 2
    }

    // Probe stand-in for the field text: never empty, and a trailing newline gets
    // a trailing space so the caret's empty last line still counts toward height.
    private var probeString: String {
        if shownText.isEmpty { return " " }
        if shownText.hasSuffix("\n") { return shownText + " " }
        return shownText
    }

    private var widthReader: some View {
        GeometryReader { g in
            SwiftUI.Color.clear.preference(key: ComposerWidthKey.self, value: g.size.width)
        }
        .onPreferenceChange(ComposerWidthKey.self) { containerWidth = $0 }
    }

    // Off-screen text laid out at both layout widths (compact drives the wrap
    // decision, expanded drives the field height), plus a single-line reference.
    private var measurementProbe: some View {
        VStack {
            Text(probeString)
                .font(.body)
                .lineLimit(5)
                .frame(width: compactTextWidth, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
                .background(GeometryReader { g in
                    SwiftUI.Color.clear.preference(key: ComposerTextHeightKey.self, value: g.size.height)
                })
            Text(probeString)
                .font(.body)
                .lineLimit(5)
                .frame(width: expandedTextWidth, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
                .background(GeometryReader { g in
                    SwiftUI.Color.clear.preference(key: ComposerExpandedHeightKey.self, value: g.size.height)
                })
            Text("M")
                .font(.body)
                .background(GeometryReader { g in
                    SwiftUI.Color.clear.preference(key: ComposerLineHeightKey.self, value: g.size.height)
                })
        }
        .hidden()
        .onPreferenceChange(ComposerTextHeightKey.self) { measuredTextHeight = $0 }
        .onPreferenceChange(ComposerExpandedHeightKey.self) { expandedTextHeight = $0 }
        .onPreferenceChange(ComposerLineHeightKey.self) { singleLineHeight = $0 }
    }

    @ViewBuilder private var leadingControl: some View {
        if stripShown {
            DictationCancelButton(store: dictation, color: composerControlColor,
                                  label: takeActive ? "Cancel dictation" : "Dismiss",
                                  action: { dictation.cancel() })
        } else {
            plusMenu
        }
    }

    @ViewBuilder private var trailingControls: some View {
        if takeActive {
            DictationStopButton(store: dictation, glyph: liveSendForeground)
        } else if stopInSendSeat {
            ComposerStopButton(stopping: stopping, action: stop)
        } else if micInSendSeat {
            DictationDisc(ground: liveSendGround, label: "Dictate", action: startDictation) {
                Image(systemName: "mic")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(liveSendForeground)
            }
        } else {
            HStack(spacing: DictationGhostMic.gapToSend) {
                if micBesideSend {
                    DictationGhostMic(color: composerControlColor, action: startDictation)
                        .disabled(store.transforming)
                }
                if stopBesideSend {
                    ComposerStopButton(stopping: stopping, beside: true, action: stop)
                }
                sendButton
            }
        }
    }

    private var plusMenu: some View {
        Menu {
            ControlGroup {
                Button { showPhotoPicker = true } label: { Label("Photos", systemImage: "photo.on.rectangle") }
                if cameraAvailable {
                    Button { showCamera = true } label: { Label("Camera", systemImage: "camera") }
                }
                Button { showFiles = true } label: { Label("Files", systemImage: "doc") }
            }
            if UIPasteboard.general.hasImages {
                Button { if let img = UIPasteboard.general.image { store.addImage(img) } } label: {
                    Label("Paste Image", systemImage: "doc.on.clipboard")
                }
            }
            Divider()
            Button {
                if canRewrite { showActions = true } else { showRewriteHint = true }
            } label: { Label("Refine with AI", systemImage: "sparkles") }
            let offers = answerOffers
            let picked = answerKind
            ForEach(AnswerKind.allCases.filter { offers[$0] != nil }, id: \.self) { kind in
                answerToggle(kind, on: picked == kind, offReason: offers[kind]?.offReason)
            }
            // Session memory is written on the Mac that runs the agent, so an SSH
            // project's terminals have nothing here to reach.
            if memoryAvailable {
                Button { showMemory = true } label: { Label("Memory", systemImage: "brain") }
            }
            if lpmCommandsOn {
                Button { saveAsCommand() } label: { Label("Save as skill", systemImage: "text.badge.plus") }
                    .disabled(store.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            Button { store.newTab() } label: { Label("New prompt", systemImage: "plus.bubble") }
            Button { openHistory(.all) } label: { Label("History", systemImage: "clock.arrow.circlepath") }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 20, weight: .medium))
                .foregroundStyle(composerControlColor)
                .frame(width: 36, height: 36)
                .contentShape(Rectangle())
        }
        .menuOrder(.fixed)
        .disabled(store.transforming || disabled)
        .popover(isPresented: $showRewriteHint, arrowEdge: .bottom) {
            Text("Type a message first — then tap to rewrite it with AI.")
                .font(.footnote)
                .padding(12)
                .presentationCompactAdaptation(.popover)
                .preferredColorScheme(colorScheme)
        }
    }

    private func answerToggle(_ kind: AnswerKind, on: Bool, offReason: String?) -> some View {
        Toggle(isOn: Binding(get: { on }, set: { _ in toggleAnswer(kind) })) {
            Label(kind.menuLabel, systemImage: kind.symbol)
            if let offReason { Text(offReason) }
        }
        .disabled(offReason != nil)
    }

    private var fieldStack: some View {
        ZStack(alignment: .topLeading) {
            if isFull {
                SwiftUI.Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture { focused = true }
            }
            if !heardWords.isEmpty {
                DictationPreview(text: shownText, maxHeight: max(1, (isFull ? fullFieldHeight : fieldHeight) - 16))
                    .padding(8)
                    .allowsHitTesting(false)
            }
            if let hint = slashArgumentHint, !fieldHidden {
                (Text(store.text).foregroundColor(.clear) + Text(hint).foregroundColor(.secondary.opacity(0.7)))
                    .font(.body)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 8)
                    .allowsHitTesting(false)
            }
            TextField(askTarget?.placeholder ?? answerKind?.placeholder
                      ?? forwardTo.map { "Message \($0)…" } ?? placeholder,
                      text: store.textBinding, axis: .vertical)
                .font(.body)
                .lineLimit(1...(isFull ? fullLineLimit : 5))
                .opacity(fieldHidden ? 0 : 1)
                .focused($focused)
                .onChange(of: focused) { _, isFocused in store.isEditorFocused = isFocused }
                .onChange(of: store.focusAsked) { _, _ in focused = true }
                .hardwareReturnSends(focus: $focused, send: send)
                .onKeyPress(.escape) {
                    guard askTarget != nil || askChoice != nil else { return .ignored }
                    model.agentDialogs.answers.clear(termId)
                    model.agentDialogs.answers.putOff(termId)
                    return .handled
                }
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .plainPunctuation(focused: focused)
                .padding(.horizontal, 8)
                .padding(.vertical, 8)
                .disabled(store.transforming || disabled)
        }
        .frame(height: isFull ? nil : fieldHeight, alignment: .topLeading)
        .frame(minHeight: isFull ? 0 : nil, maxHeight: isFull ? .infinity : nil, alignment: .topLeading)
        .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { fullFieldHeight = $0 }
    }

    private var sendButton: some View {
        let answerKind = answerKind
        let videoIdle = videoIdle
        return Menu {
            if videoIdle {
                let changed = changedFileCount
                Section("Video of") {
                    ForEach(videoSubjects) { subject in
                        Button { sendVideo(subject) } label: {
                            Label {
                                Text(subject.label)
                                Text(subject.description(changed: changed))
                            } icon: { Image(systemName: subject.symbol) }
                        }
                    }
                }
            } else {
                sendMenuItems(answerKind)
            }
        } label: {
            Image(systemName: answerKind?.sendSymbol ?? "arrow.up")
                .font(.system(size: answerKind == nil ? 16 : 14, weight: .semibold))
                .foregroundStyle(sendForeground)
                .frame(width: 32, height: 32)
                .background(sendGround)
                .clipShape(Circle())
                .frame(width: 36, height: 36)
        } primaryAction: {
            send()
        }
        .disabled(disabled || (!canSend && !isSendMenuUseful))
        .accessibilityLabel(videoIdle ? VideoSubject.sendLabel : answerKind?.sendLabel ?? "Send")
    }

    @ViewBuilder private func sendMenuItems(_ answerKind: AnswerKind?) -> some View {
        if canStay {
            Button { sendTyped(.staying) } label: { Label("Send without scrolling", systemImage: "book") }
                .disabled(!canSend)
        }

        if canQueue && askTarget == nil && editing == nil && !expandingCommand {
            Button { sendTyped(.whenDone) } label: { Label("Send when done", systemImage: "text.badge.plus") }
                .disabled(!canSend)
        }

        Button {
            let text = store.text.trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty {
                model.historySaveDraft(message: store.text, project: project, id: termId, label: label,
                                       draft: store.activeTab.draft)
                toast = ComposerToast(text: "Saved to your drafts", action: "Open Drafts", tap: .drafts)
            }
        } label: { Label("Save as draft", systemImage: "tray.and.arrow.down") }

        // A video or an image is made once, by this tab's agent: it
        // isn't run in copies.
        if terminalTools && answerKind == nil && askTarget == nil {
            Menu {
                ForEach(2...10, id: \.self) { n in
                    Button("Here plus \(n - 1) new \(n == 2 ? "copy" : "copies")") { runInDuplicates(n) }
                }
            } label: { Label("Run in duplicates", systemImage: "plus.square.on.square") }
                .disabled(store.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
    }

    private var liveSendForeground: SwiftUI.Color { terminalTools ? SwiftUI.Color(.systemBackground) : .white }
    private var liveSendGround: SwiftUI.Color { terminalTools ? .primary : .accentColor }

    private var sendForeground: SwiftUI.Color {
        if canSend { return liveSendForeground }
        return terminalTools ? SwiftUI.Color.primary.opacity(0.35) : SwiftUI.Color.secondary.opacity(0.55)
    }

    private var sendGround: SwiftUI.Color {
        if canSend { return answerOn ? Self.answerAccent : liveSendGround }
        return terminalTools ? SwiftUI.Color.primary.opacity(0.12) : SwiftUI.Color(.tertiarySystemFill)
    }

    // The menu (save draft / duplicates) is still worth offering even when there's
    // nothing to send yet — but only if there's text to act on.
    private var isSendMenuUseful: Bool {
        !disabled && !store.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !store.transforming
    }
    private var canRewrite: Bool {
        !store.transforming && !store.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var transformLockBar: some View {
        HStack(spacing: 10) {
            ProgressView().controlSize(.small)
            Text("Rewriting your prompt…")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(.secondary)
            Spacer()
            Button("Cancel") { store.cancelTransform() }
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(SwiftUI.Color.accentColor)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }

    // MARK: actions

    /// Editing a sent prompt, Send has Claude go back to before it first.
    private func send() {
        guard !expandingCommand, !takeActive, resend == nil else { return }
        if let editing, sendState.sendsTyped {
            guard let plan = editing.plan(model.conversations.list(termId).items) else {
                store.editing = nil
                return sendTyped()
            }
            let tab = store.activeTab.id
            Task { resend = ComposerResend(plan: await model.withLpmFiles(plan), tab: tab) }
            return
        }
        sendTyped()
    }

    /// Sending `/name args` for one of the user's lpm commands sends its prompt
    /// instead, filled in by the Mac.
    private func sendTyped(_ way: SendWay = .now) {
        if !answerOn, askTarget == nil, lpmCommandsOn, let run = LpmCommandRules.parseRun(store.text),
           let cmd = lpmCommand(run.name), way == .whenDone || askReply == .prompt {
            runLpmCommand(cmd.name, args: run.args, way)
            return
        }
        sendComposed(way)
    }

    private func openHistory(_ filter: HistoryScreen.Filter) {
        historyStart = filter
        showHistory = true
    }

    /// A prompt picked in History goes after what's typed, not over it, with Undo. In an
    /// empty field, the prompt is the saved draft `draft` it was opened from, if any.
    private func loadFromHistory(_ picked: String, draft: String?) {
        let before = store.text
        if before.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            store.open(picked, draft: draft)
        } else {
            store.text = before + (before.hasSuffix("\n") ? "\n" : "\n\n") + picked
            toast = ComposerToast(text: "Added after your draft", action: "Undo",
                                  tap: .restore(ComposerRestore(tab: store.activeTab.id, text: before)))
        }
        focused = true
    }

    /// How a prompt goes out: now, now with the chat left where it's being read, or once
    /// the agent at work is done.
    private enum SendWay { case now, staying, whenDone }

    private func sendComposed(_ way: SendWay = .now, approve: Bool = false) {
        switch sendState {
        case .empty:
            if let askTarget, askTarget.clears { return deliverAnswer(askTarget, "", approve: false) }
            if videoIdle { sendVideo(VideoSubject.defaultSubject) }
        case .pending:
            toast = Self.uploading
        case .ready(let body):
            sendBody(body, way, approve: approve)
        case .droppedFailures(let body):
            toast = ComposerToast(text: "Some attachments failed to upload and were left out.")
            sendBody(body, way, approve: approve)
        }
    }

    private func sendBody(_ body: String, _ way: SendWay, approve: Bool) {
        if let askTarget { return deliverAnswer(askTarget, body, approve: approve) }
        if way != .whenDone, case .answer(let target) = askReply {
            _ = model.agentDialogs.answers.start(target.option, of: target.read, agent: target.agent)
            return deliverAnswer(target, body, approve: false)
        }
        if way != .whenDone, openAgent == nil, answerKind == nil, chatCommand(body) == nil, askReply == .wait,
           let choice = model.askChoice(terminal: termId, project: project) {
            return model.agentDialogs.answers.offer(choice)
        }
        deliver(outgoing(body), way)
    }

    /// Sends what's written as the note of the yes or the no picked, while the question
    /// is still the one it was held for.
    private func answer(_ choice: AskChoice, with box: AgentDialogOption) {
        model.agentDialogs.answers.putOff(termId)
        guard let (read, agent) = model.asked(terminal: termId, project: project), choice.asks(read),
              model.agentDialogs.answers.start(box, of: read, agent: agent) else {
            toast = ComposerToast(text: AskAnswerStore.changed)
            return
        }
        sendComposed()
    }

    /// What a message sent now does while the agent waits on a question this
    /// message box knows of (AskAnswerReply.swift).
    private var askReply: AskReply {
        guard onSend == nil else { return .prompt }
        let reply = model.askReply(terminal: termId, project: project)
        return openAgent == nil ? reply : reply.toHelper
    }

    /// An answer written for the agent's question goes into the question, and is
    /// remembered as a sent prompt is.
    private func deliverAnswer(_ target: AskAnswerTarget, _ body: String, approve: Bool) {
        model.agentDialogs.answer(target, text: body, approve: approve, done: answered(body)) {
            toast = ComposerToast(text: $0)
        }
    }

    /// What becomes of the answer written here once the question has it.
    private func answered(_ body: String) -> () -> Void {
        let sent = SentDraft(store.activeTab)
        let draft = store.activeTab.draft
        return {
            if !body.isEmpty { store.noteSent(body, label: label, draft: draft) }
            store.afterSend(sent)
            dictation.noteSent()
            withAnimation(.easeOut(duration: 0.2)) { isFull = false }
        }
    }

    /// The own choice written here for the question whose card sends it now.
    private func boxedWords() -> BoxedWords {
        guard let askTarget else { return .none }
        let body: String
        switch sendState {
        case .empty: body = ""
        case .pending:
            toast = Self.uploading
            return .held
        case .ready(let text), .droppedFailures(let text): body = text
        }
        guard !body.isEmpty || askTarget.clears else { return .none }
        guard !AskWords.isTooLong(body) else {
            toast = ComposerToast(text: AskWords.tooLong)
            return .held
        }
        let settle = answered(body)
        return .words(AskWords(option: askTarget.option, text: body, done: {
            model.agentDialogs.answers.clear(termId)
            settle()
        }, failed: { toast = ComposerToast(text: $0) }))
    }

    private static var uploading: ComposerToast {
        ComposerToast(text: "Still uploading an attachment — try again in a moment.")
    }

    /// The composed prompt as it goes out: an ask for a video or an image
    /// while the next prompt is one, the prompt itself otherwise.
    private func outgoing(_ body: String) -> String {
        answerKind?.request(cli: terminalCli, prompt: body, quality: videoQuality) ?? body
    }

    /// Deliver a composed body and reset the active tab (closing it if others
    /// exist). Sent while the Mac is away, it waits above the composer instead.
    private func deliver(_ body: String, _ way: SendWay = .now) {
        guard dispatch(body, way, todo: store.activeTab.todo, draft: store.activeTab.draft) else { return }
        retireSent()
    }

    /// The prompt went out, so it leaves the field.
    private func retireSent() {
        store.afterSend()
        putAway()
    }

    private func putAway() {
        store.answer = nil
        dictation.noteSent()
        withAnimation(.easeOut(duration: 0.2)) { isFull = false }
    }

    /// The key bar's replies, except while the agent asks, before it starts too:
    /// Return in its menu would pick whichever option is highlighted, so its
    /// question's card answers it.
    private var replies: ((String) -> Void)? {
        let asks = model.agentRow(terminal: termId, project: project)?.state == .needsYou
            || model.agentDialogs.asksBeforeStart(terminal: termId) != nil
        return asks ? nil : sendReply
    }

    /// A reply from the key bar goes out as Send would send it, and leaves the draft be.
    private func sendReply(_ text: String) {
        _ = dispatch(text)
    }

    /// Sends a prompt, or has it wait on the Mac or the phone; false when it can't go.
    /// `todo` is the to-do the prompt is, which runs once it's sent, and `draft` the saved
    /// draft it was opened from, which that message then is.
    private func dispatch(_ body: String, _ way: SendWay = .now, todo: String? = nil, draft: String? = nil) -> Bool {
        if way == .whenDone {
            model.queued.queue(project: project, terminal: termId, text: forwarded(body), todo: todo,
                               at: store.activeTab.queuedAt, draft: draft)
        } else {
            switch sendNow(body, stay: way == .staying, todo: todo) {
            case .sent:
                store.noteSent(body, label: label, draft: draft)
            case .held:
                return false
            case .offline:
                guard model.promptCanWait(termId) else {
                    toast = ComposerToast(text: notSentWarning)
                    return false
                }
                store.queue(forwarded(body), todo: todo, draft: draft)
            }
        }
        Haptics.tap()
        return true
    }

    /// Send a piece of text straight into the terminal without touching the active
    /// tab ("Send now" from history); true once it's sent. The duplicate flow's current
    /// copy goes this way too, and then leaves the field.
    @discardableResult
    private func sendRaw(_ text: String, todo: String? = nil, draft: String? = nil) -> Bool {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
        switch sendNow(text, todo: todo) {
        case .sent:
            store.noteSent(text, label: label, draft: draft)
            return true
        case .held: break
        case .offline: toast = ComposerToast(text: notSentWarning)
        }
        return false
    }

    private enum SendNow { case sent, held, offline }

    /// Types a prompt into the terminal. While the agent waits on a question this
    /// message box knows of, it's held instead: pasted there, Enter would pick the
    /// highlighted answer.
    private func sendNow(_ text: String, stay: Bool = false, todo: String? = nil) -> SendNow {
        if let onSend {
            onSend(text)
            return .sent
        }
        if let command = chatCommand(text) {
            let state = model.agentRow(terminal: termId, project: project)?.state
            if command == .rewind, state == .working || state == .needsYou {
                toast = ComposerToast(text: "Claude is still working. Rewind once it's done.")
                return .held
            }
            model.chatCommands.ask(command, in: termId)
            return .sent
        }
        guard askReply == .prompt else {
            toast = ComposerToast(text: AskReply.waitTitle, detail: AskReply.waitDetail)
            return .held
        }
        return model.submit(termId, forwarded(text), stay: stay, todo: todo) ? .sent : .offline
    }

    /// /rewind or /status sent while the tab shows its chat, which answers it there.
    private func chatCommand(_ text: String) -> ChatCommand? {
        guard viewMode?.wrappedValue == .conversation, let command = ChatCommand.of(text),
              model.answersInChat(command, cli: terminalCli) else { return nil }
        return command
    }

    /// The agent whose own chat shows over the tab's, while the chat does.
    private var openAgent: OpenAgent? {
        guard onSend == nil, viewMode?.wrappedValue == .conversation else { return nil }
        return model.conversations.openAgents[termId]
    }

    /// The name of the open agent Claude passes a message on to. No other agent does.
    private var forwardTo: String? {
        terminalCli == "claude" ? openAgent.flatMap { $0.working ? $0.name : nil } : nil
    }

    /// A prompt as the terminal gets it, for Claude to pass on while an agent at work is open.
    private func forwarded(_ text: String) -> String {
        forwardTo.map { ConversationAgentsTray.forwarded(to: $0, text) } ?? text
    }

    private var notSentWarning: String {
        "Not sent — lpm isn't connected to your \(model.link.noun) right now. Your message is still here."
    }

    private func pick(_ cmd: SlashCommand) {
        if cmd.isLpm { return pickLpmCommand(cmd) }
        insertSlashCommand(cmd)
    }
    private func insertSlashCommand(_ cmd: SlashCommand) {
        replaceSlashFragment(with: "/\(cmd.name) ")
    }
    private func replaceSlashFragment(with replacement: String) {
        let text = store.text
        let head = text.lastIndex(of: "/").map { String(text[..<$0]) } ?? text
        store.text = head + replacement
        focused = true
    }

    // MARK: lpm commands

    private func lpmCommand(_ name: String) -> SlashCommand? {
        (model.slashCommands[termId] ?? []).first { $0.isLpm && $0.name.caseInsensitiveCompare(name) == .orderedSame }
    }

    /// An lpm skill picked from the menu goes in like the agent's own, as `/name `
    /// to send or add arguments to. Mid-message, what the agent reads there takes the
    /// fragment's place: its own call for the skill when it can run it, else the prompt.
    private func pickLpmCommand(_ cmd: SlashCommand) {
        let text = store.text
        let whole = text.lastIndex(of: "/").map { text[..<$0].allSatisfy(\.isWhitespace) } ?? false
        if whole { return insertSlashCommand(cmd) }
        expandLpmCommand(cmd.name, args: "") { replaceSlashFragment(with: $0.text + " ") }
    }

    /// A run goes to the agent as a skill when it can start one, else as its
    /// prompt with every variable given, like a typed message; one still unfilled
    /// leaves the prompt in the input to finish by hand.
    private func runLpmCommand(_ name: String, args: String, _ way: SendWay) {
        let run = SentDraft(store.activeTab)
        expandLpmCommand(name, args: args) { expanded in
            store.workedOut(run, as: expanded.text) {
                if expanded.missing.isEmpty { sendComposed(way) }
            }
            guard !expanded.missing.isEmpty else { return }
            toast = ComposerToast(text: LpmCommandRules.missingNote(expanded.missing))
            focused = true
        }
    }

    private func expandLpmCommand(_ name: String, args: String, then use: @escaping (LpmCommandExpansion) -> Void) {
        expandingCommand = true
        Task {
            defer { expandingCommand = false }
            do {
                use(try await model.lpmCommands.expand(project, name: name, args: args, cli: terminalCli))
            } catch {
                toast = ComposerToast(text: error.localizedDescription)
            }
        }
    }

    /// A new command holding the typed prompt, in this project's list; the editor
    /// moves it to the global one when the Mac says the project has none.
    private func saveAsCommand() {
        commandDraft = .new(scope: .project, body: store.text.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private func pickPath(_ path: String) {
        let windows = model.activeRecord?.platform == "windows"
        replaceMention(with: "@\(mentionPath(path, agent: terminalCli, windows: windows)) ")
    }
    private func pickBranch(_ branch: String) {
        replaceMention(with: "@\(branch) ")
    }
    private func pickPlace(_ place: MentionPlace) {
        replaceMention(with: place.insert + " ")
    }
    private func pickAgent(_ agent: MentionAgent) {
        replaceMention(with: agent.insert + " ")
    }
    private func replaceMention(with replacement: String) {
        guard let at = store.text.lastIndex(of: "@") else { return }
        store.text = String(store.text[..<at]) + replacement
        focused = true
    }
    private func stripMentionFragment() {
        guard let at = store.text.lastIndex(of: "@") else { return }
        store.text = String(store.text[..<at])
    }
    private func pickIssue(_ issue: RepoIssue) {
        stripMentionFragment()
        focused = true
        Task {
            do {
                store.appendText(try await model.gitExtras.readIssue(project, number: issue.number))
            } catch {
                toast = ComposerToast(text: error.localizedDescription)
            }
        }
    }
    private func pickNote(_ note: MentionNote) {
        stripMentionFragment()
        store.appendText(note.block)
        focused = true
    }
    private func pickTerminalOutput() {
        stripMentionFragment()
        model.captureTerminalOutput(termId, lines: 200) { text in
            injectBlock(label: "Terminal output", content: text)
        }
    }
    private func pickServiceLog(_ service: ServiceInfo) {
        guard let pane = service.paneIndex else { return }
        stripMentionFragment()
        let key = model.serviceLogsKey(project, pane)
        pendingLog = PendingLog(key: key, label: "\(service.name) logs")
        model.fetchServiceLogs(project, paneIndex: pane, lines: 200)
    }
    /// A service-logs reply may have landed for the pending mention; inject it.
    private func flushPendingLog() {
        guard let pending = pendingLog, let text = model.serviceLogsResult[pending.key] else { return }
        injectBlock(label: pending.label, content: text)
        model.consumeServiceLogs(pending.key)
        pendingLog = nil
    }
    private func injectBlock(label: String, content: String) {
        let trimmed = content.trimmingCharacters(in: .whitespacesAndNewlines)
        let block = "\n\n\(label):\n```\n\(trimmed)\n```\n"
        store.appendText(block, spaced: false)
        focused = true
    }

    private func loadPhotos(_ items: [PhotosPickerItem]) {
        // Reserve ordered placeholder chips on main so they keep selection order,
        // even though the loads/encodes below finish in arbitrary order.
        for item in items {
            if Self.isVideo(item) {
                let id = store.reserveVideoPlaceholder()
                Task {
                    let movie = try? await item.loadTransferable(type: PickedMovie.self)
                    await MainActor.run { store.fillVideoUpload(id, file: movie?.url) }
                }
            } else {
                let id = store.reserveImagePlaceholder()
                Task {
                    let data = try? await item.loadTransferable(type: Data.self)
                    await MainActor.run { store.fillImageUpload(id, data: data) }
                }
            }
        }
        photoItems = []
    }

    /// A Live Photo carries a movie too; it goes as its still, like any photo.
    private static func isVideo(_ item: PhotosPickerItem) -> Bool {
        let types = item.supportedContentTypes
        return types.contains { $0.conforms(to: .movie) } && !types.contains { $0.conforms(to: .image) }
    }
}

/// The composer's passing messages, factored out of the body to keep its modifier
/// chain small enough for the Swift type-checker. A failed rewrite or attachment is
/// reported by the store, however long ago, and shows once the composer is here.
private struct ComposerNotices: ViewModifier {
    @Binding var toast: ComposerToast?
    @Binding var transformError: String?
    @Binding var uploadError: String?
    let onOpenDrafts: () -> Void
    let onOpenTodos: () -> Void
    let onRestore: (ComposerRestore) -> Void
    let onReopen: (UUID) -> Void

    func body(content: Content) -> some View {
        content
            .composerToast($toast) { shown in
                switch shown.tap {
                case .drafts: onOpenDrafts()
                case .todos: onOpenTodos()
                case .restore(let before): onRestore(before)
                case .reopen(let closed): onReopen(closed)
                case nil: break
                }
            }
            .onChange(of: transformError, initial: true) { _, error in
                guard let error else { return }
                toast = ComposerToast(text: error)
                transformError = nil
            }
            .onChange(of: uploadError, initial: true) { _, error in
                guard let error else { return }
                toast = ComposerToast(text: error)
                uploadError = nil
            }
    }
}

/// A service-logs mention awaiting its reply, so the composer can inject it inline
/// when it arrives.
private struct PendingLog: Equatable {
    let key: String
    let label: String
}

/// Layout measurements for the composer pill: its width, and the probe's text and
/// single-line heights — combined to decide the inline vs. stacked layout.
private struct ComposerWidthKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}
private struct ComposerTextHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}
private struct ComposerExpandedHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}
private struct ComposerLineHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// An animated gradient border sweeping around the input while a rewrite runs.
private struct ShimmerBorder: View {
    var cornerRadius: CGFloat = 20
    @State private var angle = 0.0

    var body: some View {
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
            .strokeBorder(
                AngularGradient(
                    colors: [SwiftUI.Color.accentColor.opacity(0.1), SwiftUI.Color.accentColor,
                             SwiftUI.Color.accentColor.opacity(0.1)],
                    center: .center, angle: .degrees(angle)),
                lineWidth: 2)
            .onAppear {
                withAnimation(.linear(duration: 1.4).repeatForever(autoreverses: false)) { angle = 360 }
            }
    }
}

/// A camera capture sheet (UIImagePickerController — SwiftUI has no native camera
/// picker). Feeds the captured image straight into the composer's attachments.
private struct CameraPicker: UIViewControllerRepresentable {
    let onImage: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onImage(image) }
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}
