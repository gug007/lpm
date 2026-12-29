import SwiftUI
import UIKit

/// A terminal a task row opens, addressed before the project's tab list has
/// loaded — the same pair `NotificationTerminalDestination` takes.
struct TerminalTarget: Hashable, Identifiable {
    let project: String
    let terminalId: String

    var id: String { "\(project):\(terminalId)" }
}

/// A screen the projects list or a notification tap opens past a project's own.
enum NotificationRoute: Hashable {
    case terminal(project: String, id: String)
    case automation(project: String, id: String)
    case weeklyRecap
    case changes(project: String)
    case usage
    case stats
    case messages
}

// Root view: show pairing until at least one Mac is saved, then the projects list.
struct ContentView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.horizontalSizeClass) private var widthClass
    @Environment(\.verticalSizeClass) private var heightClass
    // The tab showing and each one's path, so a notification tap can deep-link
    // straight to its destination.
    @State private var place = HomePlace()
    // A notification target whose project the list doesn't have yet.
    @State private var awaitedProject: NotificationOpenTarget?

    var body: some View {
        Group {
            if model.savedMacs == .locked {
                Color(.systemBackground).ignoresSafeArea()
            } else if model.macs.isEmpty {
                NavigationStack { PairingView() }
            } else if twoColumns {
                ProjectsSplitView(place: $place)
                    .modifier(HomeSheets())
            } else {
                HomeTabs(place: $place)
                    .modifier(HomeSheets())
            }
        }
        .modifier(SessionAlerts())
        .onChange(of: twoColumns) { _, now in place.columnsChanged(two: now) }
        .onChange(of: model.homeTabs) { _, tabs in
            if !tabs.contains(place.tab) { place.select(.projects) }
        }
        .modifier(ConnectionSheets())
        .modifier(StartCheckSheets())
        .modifier(GenerateSheets())
        .modifier(SignInSheets())
        .modifier(ShareKnockSheets())
        .background { AgentWidgetPublisher() }
        .background { ShareDirectoryPublisher() }
        .background { KeptPromptsSender() }
        .background { LiveActivityPublisher() }
        .background { UsageWidgetPublisher() }
        .background { AppShortcutPublisher() }
        .modifier(ReviewAskPresenter())
        .onOpenURL { url in
            if url.scheme == "lpm" { model.openPairingLink(url) } else { model.openAgentWidgetLink(url) }
        }
        .onContinueUserActivity(TabHandoff.activityType) { activity in
            if let target = TabHandoff.target(activity) { model.pendingNotificationTarget = target }
        }
        .onChange(of: model.macs.isEmpty) { _, _ in model.presentPairLink() }
        .onChange(of: BuiltInTailscale.shared.status.state) { _, state in model.tailnetChanged(state) }
        .onChange(of: scenePhase) { _, phase in
            AppLock.shared.sceneChanged(phase)
            switch phase {
            case .active:
                BuiltInTailscale.shared.foreground()
                model.bootstrapIfLocked()
                model.setInForeground(true)
                model.reconnectIfNeeded()
            case .background:
                BuiltInTailscale.shared.background()
                model.setInForeground(false)
                model.suspendRecoveryDiscovery()
            default:
                model.suspendRecoveryDiscovery()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.protectedDataDidBecomeAvailableNotification)) { _ in
            model.bootstrapIfLocked()
        }
        // Consume a pending notification-tap target once its Mac has loaded.
        .onChange(of: model.pendingNotificationTarget) { _, _ in consumePendingOpen() }
        .onChange(of: model.projectsLoaded) { _, _ in consumePendingOpen() }
        .onChange(of: model.talkOffered) { _, _ in consumePendingOpen() }
        .onChange(of: model.activeMacId) { _, _ in
            place.macChanged()
            consumePendingOpen()
        }
        .onChange(of: model.projects.map(\.name)) { _, _ in
            consumePendingOpen()
            if !model.demoMode { FocusProjects.remember(model.projects) }
        }
        // The list can trail a brand-new project (a duplicate or worktree made while
        // the phone was away), so give it a moment — then drop the target rather
        // than jump there at some unrelated later moment.
        .task(id: awaitedProject) {
            guard let target = awaitedProject else { return }
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            guard !Task.isCancelled else { return }
            if model.pendingNotificationTarget == target { model.pendingNotificationTarget = nil }
            awaitedProject = nil
        }
        .onAppear {
            AppLock.shared.sceneChanged(scenePhase)
            BuiltInTailscale.shared.foreground()
            // An alert's button can start the app without showing it. The phase then
            // starts as background and never changes to it.
            if scenePhase == .background { model.setInForeground(false) }
            model.bootstrap()
            // Warm WebKit now so the first terminal opens without the ~2s cold start.
            TerminalWebPool.prewarm()
        }
    }

    /// iPad and an open iPhone Duo. A large iPhone on its side is wide too, but
    /// short: it keeps one column, so turning it never drops what's open.
    private var twoColumns: Bool { widthClass == .regular && heightClass == .regular }

    private func consumePendingOpen() {
        guard let target = model.pendingNotificationTarget else { return }
        if let serverId = target.serverId, model.activeRecord?.serverId != serverId {
            // A Mac this phone no longer has: nothing to open.
            guard let mac = model.macs.first(where: { $0.serverId == serverId }) else {
                model.pendingNotificationTarget = nil
                return
            }
            place.open(twoColumns: twoColumns)
            model.notificationOpens += 1
            model.switchTo(mac)
            return
        }
        // An `lpm generate` or `lpm signin` request, or someone asking into a
        // shared tab, shows itself once the Mac's list arrives.
        if [.generate, .signin, .share].contains(target.kind) {
            model.notificationOpens += 1
            model.pendingNotificationTarget = nil
            return
        }
        // Keep awake about to let go: the Mac's own sheet, over whatever is open.
        if target.kind == .keepAwake {
            model.link.sheetOpen = true
            model.notificationOpens += 1
            model.pendingNotificationTarget = nil
            return
        }
        // Talk, asked for from Siri or Control Center: its sheet, over the projects
        // list, once the Mac can make plans.
        if target.kind == .talk {
            guard model.talkOffered else { awaitedProject = target; return }
            if !twoColumns { place.open(twoColumns: false) }
            model.talk.begin()
            model.notificationOpens += 1
            model.pendingNotificationTarget = nil
            return
        }
        guard model.projectsLoaded else { return }

        let known = model.projects.contains(where: { $0.name == target.project })
        var project: String?
        var routes: [NotificationRoute] = []
        switch target.kind {
        case .project:
            guard known else { awaitedProject = target; return }
            project = target.project
        case .terminal:
            guard let id = target.itemId, known else { awaitedProject = target; return }
            project = target.project
            routes = [.terminal(project: target.project, id: id)]
        case .automation:
            guard let id = target.itemId else { return }
            routes = [.automation(project: target.project, id: id)]
        case .recap:
            routes = [.weeklyRecap]
        case .changes:
            guard known else { awaitedProject = target; return }
            project = target.project
            routes = [.changes(project: target.project)]
        case .usage:
            routes = [.usage]
        case .newTab:
            guard known else { awaitedProject = target; return }
            project = target.project
            model.pendingNewTab = target.project
        case .keepAwake, .generate, .signin, .share, .talk:
            return
        }
        var next = place
        next.open(project: project, routes, twoColumns: twoColumns,
                  offTerminal: model.headsUp.terminalOnScreen != nil)
        model.notificationOpens += 1
        model.pendingNotificationTarget = nil
        guard !twoColumns, next.tab != place.tab else { return place = next }
        // A screen put on a tab that isn't showing yet can come up blank, so the tab
        // goes first and what's on it after.
        place.select(next.tab)
        DispatchQueue.main.async { place = next }
    }
}

struct ProjectsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.detailOpener) private var opener
    /// In two columns: what's open beside the list.
    var selection: Binding<SidebarPick?>?
    @State private var expandedOverride: [String: Bool] = [:]
    @State private var showingSettings = false
    @State private var addingProject = false
    // The duplicate pending removal-confirmation. Removing deletes its folder from
    // disk, so it always routes through a confirmation dialog.
    @State private var removing: Project?
    // The project whose duplicate-options sheet is open. Duplicating opens the
    // options sheet (count, label, git toggles) rather than firing immediately.
    @State private var duplicating: Project?
    // Sidebar folder flows. `newFolderForProject` moves that project into a
    // freshly-named folder; `renamingFolder` renames it; `deletingFolder` confirms
    // its removal; `creatingFolder` makes a new empty folder. `folderNameText` backs
    // whichever text alert is open.
    @State private var newFolderForProject: Project?
    @State private var renamingFolder: ProjectFolder?
    @State private var deletingFolder: ProjectFolder?
    @State private var creatingFolder = false
    @State private var folderNameText = ""
    // The terminal a tapped task row opens. A task row is not a disclosure row —
    // it pushes without the chevron a NavigationLink would draw.
    @State private var openTerminal: TerminalTarget?
    @State private var openAutomation: AutomationAtWork?
    @State private var visiting: MachineVisit?
    @State private var screenWidth: CGFloat = 0
    @State private var usageRest = UsageRest()
    // The tab an agent row's menu renames.
    @State private var renamingTab: TabRename?
    // Projects whose folded seen agents are open.
    @State private var seenExpanded: Set<String> = []
    @State private var rowsInView = ListRowsInView()

    private func isExpanded(_ g: ProjectFolder) -> Bool { expandedOverride[g.id] ?? !g.collapsed }

    private func agentRows(_ project: Project,
                           tabTitles: [String: String]? = nil) -> [ProjectAgentRow] {
        withTabFacts(projectAgentRows(project, now: Int(Date().timeIntervalSince1970 * 1000),
                                      tabTitles: tabTitles ?? model.agentTabTitles[project.name] ?? [:]),
                     scheduled: project.scheduledPanes)
    }

    /// A project's agents, with its seen ones from a Mac that archives agents.
    private func listedAgents(_ project: Project) -> [ProjectAgentRow] {
        model.listedAgentRows(project, now: Int(Date().timeIntervalSince1970 * 1000),
                              tabTitles: model.agentTabTitles[project.name] ?? [:])
    }

    private var listIsEmpty: Bool { model.projects.isEmpty && model.listedMachineSections.isEmpty }

    @ViewBuilder
    private func sidebarRow(_ item: SidebarItem) -> some View {
        switch item {
        case .project(let row):
            projectLink(row, indented: false)
        case .folder(let g, let members):
            FolderHeader(name: g.name, count: members.filter { !$0.isChild }.count, expanded: isExpanded(g)) {
                expandedOverride[g.id] = !isExpanded(g)
            }
            .contextMenu {
                Button { folderNameText = g.name; renamingFolder = g } label: {
                    Label("Rename folder", systemImage: "pencil")
                }
                Button(role: .destructive) { deletingFolder = g } label: {
                    Label("Delete folder", systemImage: "trash")
                }
            }
            .tracksListRow(ListEdgeRow.folderID(g.id))
            if isExpanded(g) {
                ForEach(members) { row in
                    projectLink(row, indented: true)
                }
            }
        case .machine(let section):
            let key = "m:" + section.id
            let open = expandedOverride[key] ?? true
            Section {
                if open {
                    ForEach(section.rows) { row in
                        if section.isAway {
                            AwayProjectRow(project: row.project)
                                .tracksListRow(ListEdgeRow.projectID(row.project.name, machine: section.id))
                        } else {
                            machineProjectLink(row, in: section)
                        }
                    }
                }
            } header: {
                MachineHeader(section: section, expanded: open) { expandedOverride[key] = !open }
                    .tracksListRow(ListEdgeRow.machineID(section.id))
            }
        }
    }

    /// A project of one of the Mac's machines. It lives on that machine, so it
    /// opens in a session of its own — directly, or through the Mac when the
    /// machine isn't on this phone — while this Mac stays connected.
    @ViewBuilder
    private func machineProjectLink(_ row: SidebarRow, in section: MachineSection) -> some View {
        let agents = agentRows(row.project, tabTitles: [:])
        let indent: CGFloat = 0
        Button {
            visit(model.beginVisit(section, project: row.project.name))
        } label: {
            HStack {
                ProjectRow(project: row.project, agentCount: agents.count, stale: isStale, showsQueued: false)
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .padding(.leading, indent)
            .foregroundStyle(section.canOpen ? Color.primary : Color.secondary)
        }
        .disabled(!section.canOpen)
        .listRowSeparator(agents.isEmpty ? .automatic : .hidden, edges: .bottom)
        .tracksListRow(ListEdgeRow.projectID(row.project.name, machine: section.id))

        if !agents.isEmpty {
            ProjectTerminalDeck(project: row.project.name, rows: agents, machine: section.id,
                                indent: indent) { agent in
                if let terminal = agent.terminalId {
                    visit(model.beginVisit(section, project: row.project.name, terminal: terminal))
                }
            }
            .disabled(!section.canOpen)
        }
    }

    @ViewBuilder
    private func projectLink(_ row: SidebarRow, indented: Bool) -> some View {
        let name = row.project.name
        let agents = listedAgents(row.project)
        let fold = foldSeenAgents(agents, shown: model.seenAgentsShown, expanded: seenExpanded.contains(name))
        let automations = model.automationsAtWork[name] ?? []
        let indent: CGFloat = indented ? 20 : 0
        rowLink(name) {
            ProjectRow(project: row.project,
                       pending: model.pendingRun[name] != nil,
                       agentCount: agents.filter { !$0.seen }.count,
                       stale: isStale)
                .padding(.leading, indent)
        }
        .projectRowActions(row.project, removing: $removing, duplicating: $duplicating,
                           newFolderForProject: $newFolderForProject)
        // A project holding a deck runs into it with no rule between them: the two
        // rows are one cell, and the deck's own separator closes it.
        .listRowSeparator(agents.isEmpty && automations.isEmpty ? .automatic : .hidden, edges: .bottom)
        .tracksListRow(ListEdgeRow.projectID(name))

        if !agents.isEmpty || !automations.isEmpty {
            ProjectTerminalDeck(project: name, rows: fold.rows, folded: fold.folded,
                                expanded: seenExpanded.contains(name),
                                toggleFold: { seenExpanded.formSymmetricDifference([name]) },
                                archivable: model.canArchiveAgents,
                                finishesPaused: model.canFinishPausedAgents, renaming: $renamingTab,
                                automations: automations, openAutomation: openAutomationPage,
                                indent: indent) { agent in
                if let terminal = agent.terminalId { openTab(name, terminal) }
            }
        }
    }

    /// A project's row: pushes the project, or in two columns picks it to show
    /// beside the list.
    @ViewBuilder
    private func rowLink<Label: View>(_ name: String, @ViewBuilder label: () -> Label) -> some View {
        if let selection {
            Button { selection.wrappedValue = .project(name) } label: {
                label().frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .tag(SidebarPick.project(name))
        } else {
            NavigationLink(value: name, label: label)
        }
    }

    private func openTab(_ project: String, _ terminal: String) {
        if let opener {
            opener.route(.terminal(project: project, id: terminal))
        } else {
            openTerminal = TerminalTarget(project: project, terminalId: terminal)
        }
    }

    private func openAutomationPage(_ line: AutomationAtWork) {
        if let opener {
            opener.route(.automation(project: line.project, id: line.jobId))
        } else {
            openAutomation = line
        }
    }

    /// Opens the tab a docked question waits in.
    private func openAsk(_ ask: ProjectAsk) {
        guard let machine = ask.machine else { return openTab(ask.project, ask.terminal) }
        guard let section = model.listedMachineSections.first(where: { $0.id == machine }) else { return }
        visit(model.beginVisit(section, project: ask.project, terminal: ask.terminal))
    }

    private func visit(_ visit: MachineVisit?) {
        guard let visit else { return }
        if let opener { opener.visit(visit) } else { visiting = visit }
    }

    @ViewBuilder
    private func projectList<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        if let selection {
            List(selection: selection, content: content)
        } else {
            List(content: content)
        }
    }

    /// A screen from the toolbar's menu: pushed here, or beside the list.
    private func menuLink(_ title: String, systemImage: String, _ route: NotificationRoute) -> some View {
        RouteLink(route) { Label(title, systemImage: systemImage) }
    }

    /// Every row under Projects, top to bottom, the way the list draws them. A
    /// row folded away has no line to measure, so its header speaks for it.
    private var edgeRows: [ListEdgeRow] {
        let live = !isStale
        let onScreen = model.headsUp.terminalOnScreen
        let rows = model.sidebarItems.flatMap { item -> [ListEdgeRow] in
            switch item {
            case .project(let row):
                return ListEdgeRow.project(row.project, agents: listedAgents(row.project), asking: live)
            case .folder(let g, let members):
                guard isExpanded(g) else {
                    let agents = members.map { ($0.project, listedAgents($0.project)) }
                    return [ListEdgeRow(id: ListEdgeRow.folderID(g.id), states: agents.flatMap(\.1).edgeStates,
                                        asks: live ? agents.flatMap { ProjectAsk.all($0, agents: $1) } : [])]
                }
                return [ListEdgeRow(id: ListEdgeRow.folderID(g.id))] + members.flatMap {
                    ListEdgeRow.project($0.project, agents: listedAgents($0.project), asking: live)
                }
            case .machine(let section):
                guard expandedOverride["m:" + section.id] ?? true else {
                    let agents = section.rows.map { ($0.project, agentRows($0.project, tabTitles: [:])) }
                    return [ListEdgeRow(id: ListEdgeRow.machineID(section.id), states: agents.flatMap(\.1).edgeStates,
                                        asks: section.canOpen ? agents.flatMap {
                                            ProjectAsk.all($0, machine: section.id, agents: $1)
                                        } : [])]
                }
                return [ListEdgeRow(id: ListEdgeRow.machineID(section.id))] + section.rows.flatMap {
                    ListEdgeRow.project($0.project, machine: section.id,
                                        agents: agentRows($0.project, tabTitles: [:]), asking: section.canOpen)
                }
            }
        }
        return rows.map { $0.leavingOut(onScreen) }
    }

    /// How the phone reaches the live Mac, in the words after "Connected ·".
    private var liveMacDetail: String? { model.link.statusLine.detail }

    /// The list on screen is the one saved from the last connection, not live.
    private var isStale: Bool { model.link.listAsOf != nil && !model.link.isReady }

    /// When the saved list was last live, once a reconnect has gone on long
    /// enough to matter.
    private var listAge: Date? {
        guard isStale, !model.link.quietReconnect else { return nil }
        return model.link.listAsOf
    }

    /// A pinned project above the list: a way back to it, so it carries its light
    /// and how many agents it has, and leaves their rows to its place below.
    private func pinnedLink(_ project: Project) -> some View {
        rowLink(project.name) {
            ProjectRow(project: project,
                       pending: model.pendingRun[project.name] != nil,
                       agentCount: listedAgents(project).filter { !$0.seen }.count,
                       stale: isStale)
        }
        .projectRowActions(project, removing: $removing, duplicating: $duplicating,
                           newFolderForProject: $newFolderForProject)
        .tracksListRow(ListEdgeRow.pinnedID(project.name))
    }

    var body: some View {
        let pinned = model.pinnedProjects
        let unreadMessages = model.agentReplies().count(where: \.unread)
        projectList {
            if let selection { HomeSidebarRows(selection: selection) }
            TipSection(tip: model.projects.isEmpty ? nil : TipsStore.shared.first([.projectMenu]))
            if !pinned.isEmpty {
                Section("Pinned") {
                    ForEach(pinned) { pinnedLink($0) }
                }
            }
            let items = model.sidebarItems
            Section {
                ForEach(items.filter { !$0.isMachine }) { item in
                    sidebarRow(item)
                }
            } header: {
                if let name = model.liveMacSectionName {
                    ComputerHeaderLabel(linuxHost: model.activeRecord?.isLinuxHost == true, name: name,
                                        detail: listAge.map { "Updated \($0.clockStamp)" } ?? liveMacDetail)
                } else if let asOf = listAge {
                    Text(pinned.isEmpty ? "Updated \(asOf.clockStamp)" : "Projects · Updated \(asOf.clockStamp)")
                        .textCase(nil)
                } else if !pinned.isEmpty {
                    Text("Projects")
                }
            } footer: {
                if listAge != nil {
                    // A Mac that revoked this device is up; it just won't take
                    // anything from it, so there is nothing to wait for.
                    if model.needsRepair || model.link.identityRejected {
                        Text("Projects open read-only until this \(ThisDevice.noun) is paired with \(model.link.macLabel) again.")
                    } else {
                        Text("Projects open read-only until your \(model.link.noun) is back. Start and Stop wait for it, for up to 2 minutes.")
                    }
                }
            }
            ForEach(items.filter(\.isMachine)) { item in
                sidebarRow(item)
            }
            MergedOfferSection()
            if !listIsEmpty {
                UsageRowsSection(rest: usageRest)
            }
        }
        .restsAtBottom($usageRest, present: !listIsEmpty && !model.currentUsageRows(at: .now).isEmpty,
                       ready: model.projectsLoaded) { await model.refreshProjects() }
        .feedsUsageRows()
        .tabRenameAlert($renamingTab)
        .showsAgentEdges(rows: edgeRows, inView: rowsInView, overTabs: selection == nil, open: openAsk)
        .safeAreaInset(edge: .bottom) {
            UndoBar(message: model.pendingAgentArchive?.message) { model.undoAgentArchive() }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { screenWidth = $0 }
        .modifier(MergedCopiesWatch())
        .task(id: model.machineFeedsKey) { model.syncMachineFeeds() }
        .task(id: model.macs.count) {
            while model.macs.count > 1 && !Task.isCancelled {
                model.link.refreshReach()
                try? await Task.sleep(nanoseconds: 60_000_000_000)
            }
        }
        // Terminal rows are named after the tab they run in, and only the Mac knows
        // those names. Keyed on which projects have agents so the ask lands after
        // the project list itself has arrived, and again whenever an agent starts
        // somewhere new — a bare `.task` fires once, against an empty list.
        .task(id: model.projects.filter(\.hasAgentStatus).map(\.name)) {
            model.loadAgentTabTitles()
        }
        .modifier(ProjectsStackDestinations(enabled: selection == nil, openTerminal: $openTerminal,
                                            openAutomation: $openAutomation,
                                            visiting: $visiting))
        .onChange(of: visiting) { _, now in if now == nil { model.leaveVisit() } }
        .onChange(of: model.visitSession == nil) { _, ended in if ended { visiting = nil } }
        // Whatever was opened on another machine is off screen once the list is back.
        .onAppear { model.leaveVisit() }
        .onAppear { model.machineFeeds.listAppeared(true) }
        .onDisappear { model.machineFeeds.listAppeared(false) }
        .onChange(of: model.notificationOpens) { _, _ in
            openTerminal = nil
            openAutomation = nil
            visiting = nil
            model.leaveVisit()
        }
        .navigationTitle("Projects")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if model.talkOffered {
                ToolbarItem(placement: .topBarLeading) {
                    TalkButton()
                }
            }
            ToolbarItem(placement: .principal) {
                MacTitle(screenWidth: screenWidth)
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    // A menu row can't carry a badge, so the count rides in the
                    // label — the dot on the button is what says the menu is worth
                    // opening at all.
                    menuLink(unreadMessages > 0 ? "Messages (\(unreadMessages))" : "Messages",
                             systemImage: "bubble.left.and.text.bubble.right", .messages)
                    menuLink("Stats", systemImage: "chart.bar", .stats)
                    menuLink("Usage", systemImage: "speedometer", .usage)
                    Button { showingSettings = true } label: {
                        Label("Settings", systemImage: "gearshape")
                    }
                    if model.macUpdate.canUpdate {
                        Button { model.macUpdate.checkNow() } label: {
                            Label("Check for lpm Updates…", systemImage: "arrow.down.circle")
                        }
                        .disabled(!model.macUpdate.canCheck || !model.link.isReady)
                    }
                    Divider()
                    Button { addingProject = true } label: {
                        Label("Add Project…", systemImage: "plus.rectangle.on.folder")
                    }
                    Button { folderNameText = ""; creatingFolder = true } label: {
                        Label("New Folder…", systemImage: "folder.badge.plus")
                    }
                    PairDirectlyMenuItems()
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(.primary)
                        .overlay(alignment: .topTrailing) {
                            if unreadMessages > 0 {
                                Circle()
                                    .fill(Color.accentColor)
                                    .frame(width: 7, height: 7)
                                    .offset(x: 5, y: -5)
                            }
                        }
                        .accessibilityLabel(unreadMessages > 0 ? "More — unread messages" : "More")
                }
            }
        }
        // A bar above the list only for a problem with a fix on this iPhone. A
        // list with nothing to show puts any problem in its place instead.
        .safeAreaInset(edge: .top) {
            if !listIsEmpty {
                ConnectionStatusBar()
            }
        }
        .overlay {
            if listIsEmpty {
                if let issue = model.link.visibleIssue, !issue.isConnecting {
                    IssueCard(issue: issue)
                        .padding(.horizontal, 20)
                } else if model.projectsLoaded {
                    ContentUnavailableView {
                        Label("No projects yet", systemImage: "folder")
                    } description: {
                        Text("Add a folder on your Mac, clone a repository, or connect one over SSH.")
                    } actions: {
                        Button("Add Project") { addingProject = true }
                            .buttonStyle(.borderedProminent)
                    }
                } else {
                    ProjectListSkeleton()
                }
            }
        }
        .animation(.default, value: model.projectsLoaded)
        .animation(.default, value: model.link.visibleIssue)
        .animation(.default, value: listAge)
        .modifier(RemoveCopiesQuestion(
            removing: Binding(get: { removing.map { [$0] } ?? [] }, set: { removing = $0.first })
        ))
        .sheet(item: $duplicating) { p in
            DuplicateOptionsView(project: p, defaults: model.duplicateDefaults) { options in
                model.duplicateProject(p, options: options)
            }
        }
        .sheet(isPresented: $showingSettings) {
            SettingsSheet()
        }
        .sheet(isPresented: $addingProject) {
            AddProjectSheet()
        }
        .modifier(FolderManagementModals(
            creatingFolder: $creatingFolder,
            newFolderForProject: $newFolderForProject,
            renamingFolder: $renamingFolder,
            deletingFolder: $deletingFolder,
            folderNameText: $folderNameText
        ))
        .safeAreaInset(edge: .bottom) {
            if let progress = model.duplicateProgress {
                DuplicateProgressBar(progress: progress)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .safeAreaInset(edge: .bottom) {
            MacUpdateBar()
        }
        .animation(.default, value: model.macUpdate.showsBar)
        .safeAreaInset(edge: .top) {
            if model.demoMode {
                DemoBanner { model.exitDemo() }
            }
        }
        .animation(.default, value: model.duplicateProgress == nil)
    }
}

/// A slim banner across the top of the projects list while Demo Mode is active,
/// with an Exit affordance back to the pairing screen.
struct DemoBanner: View {
    let onExit: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "play.circle.fill")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.purple)
            Text("Demo — sample projects")
                .font(.footnote.weight(.medium))
            Spacer()
            Button("Exit", action: onExit)
                .font(.footnote.weight(.semibold))
                .tint(.purple)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(Color.purple.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .padding(.horizontal, 16)
        .padding(.bottom, 6)
        .background(Color(.systemGroupedBackground))
    }
}

/// Opens a terminal named only by its id — the destination behind a notification
/// tap or an agent row, both of which know the terminal before the project's tab
/// list has loaded.
struct NotificationTerminalDestination: View {
    @Environment(AppModel.self) private var model
    let projectName: String
    let terminalId: String
    /// The tab as its list last had it, while the Mac can't list it.
    @State private var kept: (mac: UUID?, terminal: TerminalInfo)?

    private var project: Project? {
        model.projects.first { $0.name == projectName }
    }

    private var terminal: TerminalInfo? {
        guard let listed = model.terminals[projectName] else {
            return kept?.mac == model.activeMacId ? kept?.terminal : nil
        }
        return listed.first { $0.id == terminalId }
    }

    var body: some View {
        Group {
            if let project, let terminal {
                TerminalScreen(term: terminal, project: project)
            } else if model.terminals[projectName] != nil {
                ContentUnavailableView("Terminal unavailable", systemImage: "terminal")
                    .navigationTitle("Terminal")
                    .navigationBarTitleDisplayMode(.inline)
            } else {
                ProgressView("Opening terminal…")
                    .navigationTitle("Terminal")
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
        .ownsBottomEdge()
        // Again after a Mac switch or a reconnect: switching clears the list this
        // waits on, and a bare `.task` would never ask for it again.
        .task(id: "\(model.activeMacId?.uuidString ?? "")-\(model.connection == .ready)") {
            model.loadTerminals(projectName)
            let mac = model.activeMacId
            guard model.macAway, kept?.mac != mac else { return }
            let tab = await model.savedAgentTabs(projectName).first { $0.id == terminalId }
            if let tab { kept = (mac, tab) }
        }
    }
}

/// A bottom HUD shown while a duplicate batch runs, streaming per-copy progress.
private struct DuplicateProgressBar: View {
    let progress: DuplicateProgress

    var body: some View {
        HStack(spacing: 12) {
            ProgressView().controlSize(.small)
            VStack(alignment: .leading, spacing: 2) {
                Text("Duplicating \(progress.source)")
                    .font(.subheadline.weight(.medium))
                    .lineLimit(1)
                Text(progress.total > 0 ? "\(progress.done) of \(progress.total)" : "Working…")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
            }
            Spacer()
            if progress.total > 1 {
                ProgressView(value: Double(progress.done), total: Double(progress.total))
                    .frame(width: 64)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal)
        .padding(.bottom, 6)
    }
}

/// The project-list row actions, matching the desktop context menu but scoped to
/// what's safe from a phone: Duplicate for any local project, and Remove for a
/// duplicate (which deletes its folder). Offered as both a swipe and a long-press
/// context menu; Remove always routes through a confirmation via `removing`.
/// The four sidebar-folder dialogs (new folder, new-folder-and-move, rename,
/// delete), grouped off the projects list so its modifier chain stays small enough
/// for the type-checker. `folderNameText` backs whichever text alert is open.
private struct FolderManagementModals: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var creatingFolder: Bool
    @Binding var newFolderForProject: Project?
    @Binding var renamingFolder: ProjectFolder?
    @Binding var deletingFolder: ProjectFolder?
    @Binding var folderNameText: String

    func body(content: Content) -> some View {
        content
            .alert("New folder", isPresented: $creatingFolder) {
                TextField("Folder name", text: $folderNameText)
                Button("Cancel", role: .cancel) {}
                Button("Create") { model.createFolder(name: folderNameText) }
            }
            .alert("New folder", isPresented: Binding(
                get: { newFolderForProject != nil },
                set: { if !$0 { newFolderForProject = nil } }
            ), presenting: newFolderForProject) { p in
                TextField("Folder name", text: $folderNameText)
                Button("Cancel", role: .cancel) {}
                Button("Create & move") { model.moveProject(p, toFolderNamed: folderNameText) }
            } message: { p in
                Text("Move “\(p.label)” into a new folder.")
            }
            .alert("Rename folder", isPresented: Binding(
                get: { renamingFolder != nil },
                set: { if !$0 { renamingFolder = nil } }
            ), presenting: renamingFolder) { folder in
                TextField("Folder name", text: $folderNameText)
                Button("Cancel", role: .cancel) {}
                Button("Save") { model.renameFolder(folder, newName: folderNameText) }
            }
            .confirmationDialog(
                "Delete folder?",
                isPresented: Binding(get: { deletingFolder != nil }, set: { if !$0 { deletingFolder = nil } }),
                titleVisibility: .visible,
                presenting: deletingFolder
            ) { folder in
                Button("Delete folder", role: .destructive) { model.deleteFolder(folder) }
                Button("Cancel", role: .cancel) {}
            } message: { folder in
                Text("“\(folder.name)” is removed and its projects move back out to the top level. The projects themselves aren't deleted.")
            }
    }
}

private struct ProjectRowActions: ViewModifier {
    @Environment(AppModel.self) private var model
    let project: Project
    @Binding var removing: Project?
    @Binding var duplicating: Project?
    // Set to present the "new folder" alert that moves this project into it.
    @Binding var newFolderForProject: Project?
    // The status waiting on its line before it lands on the row.
    @State private var noteFor: WorkStatusChoice?
    @State private var editingAbout = false

    // The folder this project currently sits in (nil = top level), so the menu can
    // offer "No folder" and skip the folder it's already in.
    private var currentFolderId: String? {
        model.groups.first(where: { $0.members.contains(project.name) })?.id
    }

    func body(content: Content) -> some View {
        content
            .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                if project.isDuplicate {
                    Button(role: .destructive) { removing = project } label: {
                        Label("Remove", systemImage: "trash")
                    }
                }
                if !project.isRemote {
                    Button { duplicating = project } label: {
                        Label("Duplicate", systemImage: "plus.square.on.square")
                    }
                    .tint(.indigo)
                }
            }
            .contextMenu {
                if !project.running, !project.profiles.isEmpty {
                    Menu {
                        ProfileMenuItems(project: project) { model.startProject(project, profile: $0) }
                    } label: {
                        Label("Start with profile", systemImage: "play.circle")
                    }
                }
                if project.canHaveWorkStatus {
                    WorkStatusMenu(project: project, noteFor: $noteFor)
                }
                if model.canEditAbout {
                    Button { editingAbout = true } label: {
                        Label("About…", systemImage: "info.circle")
                    }
                }
                if model.canPinProjects {
                    let pinned = model.isPinned(project)
                    Button { model.setPinned(project, !pinned) } label: {
                        Label(pinned ? "Unpin" : "Pin to top", systemImage: pinned ? "pin.slash" : "pin")
                    }
                }
                if !project.isRemote {
                    moveToFolderMenu
                    Button { duplicating = project } label: {
                        Label("Duplicate", systemImage: "plus.square.on.square")
                    }
                }
                if project.isDuplicate {
                    Button(role: .destructive) { removing = project } label: {
                        Label("Remove duplicate", systemImage: "trash")
                    }
                }
            }
            .workStatusNotePrompt(project: project, noteFor: $noteFor)
            .sheet(isPresented: $editingAbout) {
                ProjectAboutSheet(project: project, editing: true)
            }
    }

    private var moveToFolderMenu: some View {
        Menu {
            ForEach(model.groups) { folder in
                if folder.id != currentFolderId {
                    Button(folder.name) { model.moveProject(project, to: folder) }
                }
            }
            Button { newFolderForProject = project } label: {
                Label("New folder…", systemImage: "folder.badge.plus")
            }
            if currentFolderId != nil {
                Divider()
                Button { model.moveProject(project, to: nil) } label: {
                    Label("No folder", systemImage: "folder.badge.minus")
                }
            }
        } label: {
            Label("Move to folder", systemImage: "folder")
        }
    }
}

private extension View {
    func projectRowActions(
        _ project: Project,
        removing: Binding<Project?>,
        duplicating: Binding<Project?>,
        newFolderForProject: Binding<Project?>
    ) -> some View {
        modifier(ProjectRowActions(project: project, removing: removing,
                                   duplicating: duplicating, newFolderForProject: newFolderForProject))
    }
}

struct FolderHeader: View {
    let name: String
    let count: Int
    let expanded: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(spacing: 8) {
                Image(systemName: expanded ? "chevron.down" : "chevron.right")
                    .font(.caption2).foregroundStyle(.secondary)
                Text(name).fontWeight(.medium)
                Spacer()
                Text("\(count)").font(.caption).foregroundStyle(.secondary)
            }
        }
        .buttonStyle(.plain)
    }
}

struct ProjectRow: View {
    @Environment(AppModel.self) private var model
    let project: Project
    var pending: Bool = false
    /// How many terminals the project has going. What each of them is doing is in
    /// the deck underneath, so the row itself only counts them.
    var agentCount: Int = 0
    /// From the list saved at the last connection: what was running then, not now.
    var stale: Bool = false
    /// Starts and stops waiting on the live Mac. Off for another machine's
    /// project, whose name can match one of the Mac's own.
    var showsQueued: Bool = true

    var body: some View {
        HStack {
            Group {
                if pending {
                    ProgressView().controlSize(.mini)
                } else if project.configError != nil {
                    Circle().fill(.red).frame(width: 8, height: 8)
                        .accessibilityLabel("Config error")
                } else {
                    RunningDot(running: project.isUp, stale: stale, crashed: project.crashSummary,
                               restarting: project.restartingSummary)
                }
            }
            .frame(width: 14)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(project.label)
                        .foregroundStyle(project.configError == nil && !project.isDuplicate ? .primary : .secondary)
                    ProjectLinkIcons(project: project)
                }
                if let status = project.workStatus {
                    WorkStatusLine(status: status)
                }
                if let sync = project.unfinishedSync {
                    UnfinishedSyncLine(sync: sync)
                }
                if showsQueued {
                    ForEach(model.link.queued(for: project.name)) { action in
                        QueuedActionLine(action: action)
                    }
                }
            }
            Spacer()
            if agentCount > 0 {
                Text("\(agentCount)")
                    .font(.caption.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 6)
                    .frame(minWidth: 20, minHeight: 20)
                    .background(Color(.tertiarySystemFill), in: Capsule())
                    .accessibilityLabel(agentCount == 1 ? "1 terminal" : "\(agentCount) terminals")
            }
        }
    }
}

/// The green (running) / grey (stopped) status dot, shared across the projects
/// list and the project detail header. Red when a service it started crashed.
struct RunningDot: View {
    let running: Bool
    var size: CGFloat = 8
    /// Last known, not live: a running project shows as a ring, not a lit dot.
    var stale: Bool = false
    /// Which started services crashed ("web exited with code 1"); nil when none.
    var crashed: String? = nil
    /// Which crashed services the Mac is starting again; nil when none.
    var restarting: String? = nil

    var body: some View {
        if let crashed, !stale {
            Circle()
                .fill(.red)
                .frame(width: size, height: size)
                .accessibilityLabel(crashed)
        } else if let restarting, !stale {
            Circle()
                .strokeBorder(.orange, lineWidth: 1.5)
                .frame(width: size, height: size)
                .accessibilityLabel(restarting)
        } else if stale && running {
            Circle()
                .strokeBorder(Color.secondary, lineWidth: 1.5)
                .frame(width: size, height: size)
        } else {
            Circle()
                .fill(running && !stale ? .green : .secondary)
                .frame(width: size, height: size)
        }
    }
}

/// A Start, Stop or Run tapped while the Mac was away, shown on its project:
/// waiting (with Cancel), or not sent after the wait ran out (with Try again).
struct QueuedActionLine: View {
    @Environment(AppModel.self) private var model
    let action: QueuedAction

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: action.expired ? "exclamationmark.circle" : "clock")
            Text(action.expired ? "\(action.verb) wasn't sent" : "\(action.verb) · waiting for the \(model.link.noun)")
            Text("·")
            Button(action.expired ? "Try again" : "Cancel") {
                if action.expired { model.link.retryQueued(action.id) } else { model.link.cancelQueued(action.id) }
            }
            .buttonStyle(.borderless)
            .fontWeight(.semibold)
            if action.expired {
                Button {
                    model.link.cancelQueued(action.id)
                } label: {
                    Image(systemName: "xmark")
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Dismiss")
            }
        }
        .font(.caption)
        .foregroundStyle(action.expired ? Color.red : Color.orange)
    }
}

/// Shown in place of the terminal when another surface (a desktop window or
/// another phone) currently owns it. "Take control" moves ownership here.
struct ControlHandoffView: View {
    let ownerLabel: String
    var background: Color = .black
    let onTakeControl: () -> Void
    @State private var taking = false

    var body: some View {
        ZStack {
            // Match the terminal's ground so there's no flash behind it.
            background
            ContentUnavailableView {
                Label("Active on \(ownerLabel)", systemImage: "terminal.fill")
            } description: {
                Text("This terminal is shown and controlled elsewhere.")
            } actions: {
                Button {
                    Haptics.tap()
                    taking = true
                    onTakeControl()
                } label: {
                    Text(taking ? "Taking control…" : "Take control")
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
                .disabled(taking)
            }
        }
        .environment(\.colorScheme, .dark)
        // The view is removed on a successful claim; if the claim fails or is
        // dropped, recover so the button becomes tappable again instead of
        // spinning "Taking control…" forever.
        .task(id: taking) {
            guard taking else { return }
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            if !Task.isCancelled { taking = false }
        }
    }
}
