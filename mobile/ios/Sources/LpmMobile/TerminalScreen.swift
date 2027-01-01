import SwiftUI

/// A single terminal: xterm.js (in a WKWebView) renders output the client streams
/// in and posts keystrokes back — the same emulator the desktop uses, so rendering
/// matches and scrollback works. The nav bar floats translucently over the top.
struct TerminalScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let term: TerminalInfo
    let project: Project
    @State private var composerRoom: CGFloat = 0
    @State private var textExtent = TextExtent()
    // Flips when the first screen snapshot renders, hiding the loading spinner.
    @State private var hasContent = false
    // A terminal spawned by running an action from this screen — pushed on top.
    @State private var switched: TerminalInfo?
    // A fork into a copy of the project from this conversation entry, waiting
    // to be confirmed.
    @State private var forkingAt: String?
    // A file path tapped in the terminal, open in the preview sheet.
    @State private var preview: FilePreviewTarget?
    /// A file a conversation's turn changed, opened in the project's review.
    @State private var reviewing: ReviewFocus?
    // The tab lpm reopened in this one's place after restarting, or ran again
    // when asked to; the screen carries on with it.
    @State private var successor: TerminalInfo?
    @State private var reopened = false
    // The bar's middle, which the title keeps to whatever buttons flank it.
    @State private var barAxis: CGFloat?
    @State private var find = TerminalFind()
    @State private var lastOutput = TerminalLastOutput()
    @State private var bannerHeight: CGFloat = 0
    // Something live has been on screen, and what the phone kept for when it hasn't.
    @State private var live = false
    @State private var saved: SavedAgentTab?
    @State private var savedShown = false
    // The turns of an agent that shows no chat, listed to undo one.
    @State private var pickingTurn = false
    // Phone-local terminal preferences (Settings → Terminal).
    @AppStorage(TerminalPrefs.fontSizeKey) private var fontSize = TerminalPrefs.defaultFontSize
    @AppStorage(TerminalPrefs.themeKey) private var themeRaw = TerminalPrefs.defaultTheme.rawValue
    // What agent tabs show, terminal or conversation (the "…" menu's View).
    @AppStorage(TerminalViewMode.storageKey) private var viewMode = TerminalViewMode.conversation
    @Environment(\.colorScheme) private var appScheme

    private var theme: TerminalTheme { TerminalPrefs.theme(themeRaw) }
    private var liveProject: Project { model.projects.first(where: { $0.name == term.project }) ?? project }
    /// The terminal on screen, as the project's list has it now (a rename shows).
    private var current: TerminalInfo {
        let shown = successor ?? term
        return model.terminals[shown.project]?.first { $0.id == shown.id } ?? shown
    }
    /// Still looking for the tab lpm reopened in this one's place.
    private var awaitingReopen: Bool {
        guard model.endedTerminals[current.id]?.replaceable == true else { return false }
        return model.demoMode || model.link.isReady
    }

    var body: some View {
        // A terminal is shown live in exactly one place at a time. When the
        // desktop (or another phone) owns it, show a "take control" placeholder
        // instead of a second, mis-sized copy — but keep the web view MOUNTED
        // underneath so this phone stays subscribed (a presenter / candidate
        // owner) and takes over instantly on claim. A chat draws no screen, so it
        // neither takes control nor needs it.
        let term = current
        let controlled = model.isControlled(term.id)
        let ended = model.endedTerminals[term.id]
        let restored = model.movedTab(for: term) ?? model.restoredTab(for: term)
        let accountMove = model.accountMove(for: term)
        // The agent whose conversation the screen can show in place of the terminal.
        let source = model.conversationSource(terminal: term.id, project: term.project)
        let conversation = viewMode == .conversation ? source : nil
        // What the phone kept of the tab, while the Mac is away and nothing live is up.
        let kept = model.macAway && !live ? saved : nil
        // A conversation read earlier says more than its last answer.
        let reads = conversation != nil && !model.conversations.list(term.id).items.isEmpty
        let keptAnswer = kept.flatMap { !reads && (viewMode == .conversation || $0.screen == nil) ? $0.answer : nil }
        // Terminal and Chat, in the "…" menu and on the composer's key bar.
        let views = source != nil || (kept?.screen != nil && kept?.answer != nil) ? $viewMode : nil
        // The Mac still has the tab, so it can be run again or closed from here.
        let listed = model.terminals[term.project]?.contains { $0.id == term.id } == true
        let endedHere = ended.flatMap { !$0.restarted && listed && accountMove == nil ? $0 : nil }
        // A conversation takes the app's appearance, and lights the screen around it
        // too: the bar, the keys and the composer. The terminal keeps its dark theme.
        let chrome: ColorScheme = conversation != nil && keptAnswer == nil ? appScheme : .dark
        let mode = conversation != nil && keptAnswer == nil ? model.conversations.list(term.id).mode : nil
        let chatting = conversation != nil && keptAnswer == nil ? AnswerSource(terminal: term.id, project: term.project) : nil
        let ground = chrome == .dark ? theme.backgroundColor : .white
        // The terminal sits WITHIN the safe area (below the nav bar), so its top
        // rows aren't hidden under the title; the composer sits below it and rides
        // above the keyboard when it opens.
        return VStack(spacing: 0) {
            ZStack {
                // Resizing the web view every keyboard frame reflowed xterm and sent
                // the Mac a PTY resize each time; it slides instead and refits once.
                KeyboardSteadyFrame(extent: textExtent) { hidden in
                    WebTerminalView(term: term, onFirstContent: {
                        withAnimation(.easeOut(duration: 0.2)) {
                            hasContent = true
                            live = true
                        }
                    }, hiddenInsets: hidden, textExtent: textExtent, fontSize: fontSize, theme: theme, onOpenPath: { paths, line in
                        openPaths(paths, line: line, in: term)
                    }, find: find, lastOutput: lastOutput, onAddToPrompt: controlled && ended == nil ? { text in
                        model.composerStore(for: term.id, project: term.project, label: term.label).appendQuoted(text)
                        Haptics.tap()
                    } : nil, savedScreen: model.macAway ? saved?.screen?.text : nil, onSavedShown: { savedShown = true },
                    chat: conversation != nil)
                        .environment(model)
                        .id(term.id)
                }
                // Covered, the terminal stays mounted and live: the composer sends
                // through it.
                .allowsHitTesting(conversation == nil && keptAnswer == nil)
                .accessibilityHidden(conversation != nil || keptAnswer != nil)
                if controlled && !hasContent && ended == nil && !(kept != nil && savedShown) && keptAnswer == nil {
                    TerminalLoadingView(background: theme.backgroundColor)
                }
                if !controlled && ended == nil && kept == nil && conversation == nil {
                    ControlHandoffView(ownerLabel: model.controlOwnerLabel(term.id),
                                       background: theme.backgroundColor) {
                        model.claimControl(term.id)
                    }
                }
                if let conversation {
                    let openFile = OpenConversationFile(terminal: term.id) { openPaths([$0], line: $1, in: term) }
                    AgentConversationView(source: conversation, background: theme.backgroundColor,
                                          onOpenPath: { openPaths([$0], in: term) },
                                          onCompose: {
                                              model.composerStore(for: term.id, project: term.project, label: term.label)
                                                  .appendParagraph($0)
                                          },
                                          onEditPrompt: {
                                              model.editPrompt($0, item: $1, images: $2, in: term, from: conversation)
                                          },
                                          onShowTerminal: { viewMode = .terminal },
                                          onReview: { reviewing = ReviewFocus(path: $0) },
                                          onFocusComposer: {
                                              model.composerStore(for: term.id, project: term.project, label: term.label)
                                                  .focusAsked += 1
                                          },
                                          onSend: { model.submit(term.id, $0) },
                                          onRewind: model.canRewind(cli: term.cli)
                                              ? { await model.rewind(project: term.project, terminal: term.id, plan: $0, code: $1) }
                                              : nil,
                                          onFork: model.canUseTabMenu && term.canFork && term.cli == "claude"
                                              ? { model.forkTerminal(term, at: $0, onSpawn: openSpawned) } : nil,
                                          onForkCopy: model.canUseTabMenu && term.canForkCopy && term.cli == "claude"
                                              ? { forkingAt = $0 } : nil,
                                          onAskAside: model.canUseTabMenu && term.canFork
                                              ? { model.askAside(term, at: $0, about: $1, onSpawn: openSpawned) } : nil,
                                          onTodo: model.todos.available ? { words in
                                              model.composerStore(for: term.id, project: term.project, label: term.label)
                                                  .notice = model.keepAsTodo(words, from: term.project)
                                          } : nil,
                                          onRunCommand: model.canTypeInNewTerminal
                                              ? { model.typeInNewTerminal(term.project, $0, onSpawn: openSpawned) } : nil,
                                          onOpenTerminal: openSpawned)
                        .environment(\.openConversationFile, openFile)
                        .id(term.id)
                }
                if let keptAnswer {
                    SavedAnswerView(answer: keptAnswer, background: theme.backgroundColor, topInset: bannerHeight + 8)
                }
                // Without this the terminal just freezes silently while the link
                // is down — keystrokes and scroll are live traffic, dropped by
                // design, so the user needs to see WHY nothing responds.
                if model.connection != .ready {
                    TerminalConnectionBanner(lastSeen: kept?.lastSeen)
                    .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { bannerHeight = $0 }
                    .frame(maxHeight: .infinity, alignment: .top)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                } else if let ended, endedHere == nil {
                    TerminalEndedBanner(text: ended.message)
                    .frame(maxHeight: .infinity, alignment: .top)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                } else if reopened {
                    TerminalEndedBanner(text: "Reopened after lpm restarted", icon: "arrow.clockwise")
                    .frame(maxHeight: .infinity, alignment: .top)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                }
                if let accountMove {
                    TerminalAccountMoveView(account: accountMove, background: theme.backgroundColor)
                        .transition(.opacity)
                }
            }
            .overlay(alignment: .top) {
                if find.isOpen {
                    TerminalFindBar(find: find)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.2), value: find.isOpen)
            .animation(.easeOut(duration: 0.2), value: model.connection == .ready)
            .animation(.easeOut(duration: 0.2), value: ended)
            .animation(.easeOut(duration: 0.2), value: reopened)
            .animation(.easeOut(duration: 0.2), value: accountMove)
            .undoTurnHost(term: term, picking: $pickingTurn)
            .modifier(TerminalAskWatch(term: term, chat: conversation != nil))
            // A conversation's error card offers the move itself.
            if ended == nil, accountMove == nil, let stop = model.limitStop(for: term),
               !(stop.kind == "limit" && conversation.map(model.limitCardOffersMove) == true) {
                TerminalLimitStopBar(term: term, stop: stop, scheme: chrome) { t in
                    model.claimControl(t.id)
                    switched = t
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
            // A chat reads and sends without holding control, so it keeps its composer.
            if (controlled || conversation != nil) && ended == nil {
                TerminalComposer(store: model.composerStore(for: term.id, project: term.project, label: term.label),
                                 terminalBackground: ground, scheme: chrome,
                                 fullHeight: composerRoom, viewMode: views)
                    .environment(model)
                    .id(term.id)
            } else if let endedHere {
                TerminalEndedBar(label: term.label, ending: endedHere, background: ground, scheme: chrome,
                                 onRestart: model.canRestartTerminals ? { model.restartTerminal(term) } : nil,
                                 onClose: term.closable ? {
                                     model.closeTerminal(term.project, id: term.id)
                                     dismiss()
                                 } : nil)
            }
        }
            .background(ground.ignoresSafeArea(.all, edges: .all))
            // The space on offer, not what's in it: a composer taller than the screen
            // after rotating would otherwise keep reading as the room it needs.
            .frame(minHeight: 0, maxHeight: .infinity)
            .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { composerRoom = $0 }
            .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).midX } action: { barAxis = $0 }
            .navigationTitle(term.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) { TerminalTitle(term: term, axis: barAxis) }
            }
            .followsGitChanges(term.project)
            .followsChatModel(chatting)
            .projectMenuToolbar(project: liveProject, terminal: term,
                                onFind: controlled && ended == nil && conversation == nil ? { find.open() } : nil,
                                lastOutput: controlled && conversation == nil ? lastOutput : nil,
                                onUndoTurns: model.canUndoTurn && !term.cli.isEmpty && conversation == nil
                                    ? { pickingTurn = true } : nil,
                                viewMode: views,
                                modeMenu: conversation.flatMap { source in
                                    mode.map { ConversationModeMenu(source: source, mode: $0) }
                                },
                                modelMenu: chatting.flatMap { source in
                                    model.chatModels.known[term.id].map { ConversationModelMenu(source: source, running: $0) }
                                },
                                onSpawnedTerminal: openSpawned)
            .navigationDestination(item: $switched) { TerminalScreen(term: $0, project: liveProject).environment(model) }
            .tabMenuConfirmations(forkingIntoCopy: Binding(get: { forkingAt.map { _ in term } },
                                                           set: { if $0 == nil { forkingAt = nil } }),
                                  closingOthers: .constant(nil), at: forkingAt)
            .yieldsKeyboard(while: reviewing != nil || preview != nil) {
                model.composerStore(for: term.id, project: term.project, label: term.label)
            }
            .sheet(item: $reviewing) { focus in
                NavigationStack {
                    GitReviewView(project: liveProject, focus: focus.path, from: term.id)
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) {
                                Button("Done") { reviewing = nil }
                            }
                        }
                }
                .environment(model)
            }
            .sheet(item: $preview) { target in
                FilePreviewSheet(target: target, onMention: controlled && ended == nil ? { path, line in
                    let path = mentionPath(path, agent: term.cli, windows: model.activeRecord?.platform == "windows")
                    model.composerStore(for: term.id, project: term.project, label: term.label).appendText("@\(path)\(line) ")
                } : nil)
                .environment(model)
            }
            .task(id: "\(term.id)|\(model.macAway)") {
                let kept = model.macAway ? await model.savedAgentTab(term.id) : nil
                if !Task.isCancelled { saved = kept }
            }
            .onAppear { model.headsUp.terminalOnScreen = term.id }
            .onDisappear {
                if model.headsUp.terminalOnScreen == term.id { model.headsUp.terminalOnScreen = nil }
            }
            .onChange(of: restored) { _, next in
                if let next { follow(next) }
            }
            // lpm restores a project's tabs as it starts up, so its list can
            // take a while to hold the one standing in for this.
            .task(id: awaitingReopen) {
                guard awaitingReopen else { return }
                let id = current.id
                for _ in 0..<10 {
                    model.loadTerminals(term.project)
                    try? await Task.sleep(nanoseconds: 4_000_000_000)
                    if Task.isCancelled { return }
                }
                model.restartLapsed(id)
            }
            .task(id: reopened) {
                guard reopened else { return }
                try? await Task.sleep(nanoseconds: 4_000_000_000)
                if !Task.isCancelled { reopened = false }
            }
            // Fallback: never leave the spinner up if no snapshot ever arrives
            // (e.g. the link drops mid-open).
            .task(id: term.id) {
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                withAnimation { hasContent = true }
            }
            // Solid bar matching the ground, scoped to this screen — the terminal sits
            // below it (safe area), so the bar reads as one continuous surface with it
            // instead of letting the app's background show through. `.dark` keeps
            // title/back white on a terminal (every theme has a dark bg).
            .toolbarBackground(ground, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(chrome, for: .navigationBar)
            .ownsBottomEdge()
            .tabHandoff(term)
    }

    // The new terminal is owned by the desktop that opened it; claim it for this
    // phone before pushing so the pushed screen renders live instead of a "take
    // control" placeholder.
    private func openSpawned(_ t: TerminalInfo) {
        model.claimControl(t.id)
        switched = t
    }

    private func openPaths(_ paths: [String], line: Int = 0, in term: TerminalInfo) {
        Haptics.tap()
        preview = FilePreviewTarget(project: term.project, paths: paths, line: line)
    }

    /// Carry on with the tab lpm reopened: what was typed here goes with it, and
    /// so does control if this phone had it. A restart asked for here needs no
    /// word that it happened.
    private func follow(_ next: TerminalInfo) {
        let old = current
        // Run again or moved to another account on request, rather than reopened
        // by lpm starting up.
        let replacedHere = model.endedTerminals[old.id]?.restarting == true || next.switchedFrom == old.id
        if model.isControlled(old.id) && !model.showsChat(old.id) { model.claimControl(next.id) }
        model.carryComposerDraft(from: old.id, to: next)
        hasContent = false
        live = false
        savedShown = false
        successor = next
        reopened = !replacedHere
    }
}

/// A file to open the project's review at; nil opens it on every change.
struct ReviewFocus: Identifiable {
    let path: String?
    var id: String { path ?? "" }
}
