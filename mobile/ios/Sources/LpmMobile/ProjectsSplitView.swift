import SwiftUI

/// Where the projects list sends what it opens. On a phone that's its own stack;
/// in two columns it's the detail column beside it.
struct DetailOpener {
    let route: (NotificationRoute) -> Void
    let visit: (MachineVisit) -> Void
}

private struct DetailOpenerKey: EnvironmentKey {
    static let defaultValue: DetailOpener? = nil
}

extension EnvironmentValues {
    var detailOpener: DetailOpener? {
        get { self[DetailOpenerKey.self] }
        set { self[DetailOpenerKey.self] = newValue }
    }
}

/// The screens the projects list and a notification tap open, in whichever
/// stack shows them.
struct ProjectRoutes: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content
            .navigationDestination(for: String.self) { name in
                if let p = model.projects.first(where: { $0.name == name }) {
                    ProjectDetail(project: p)
                }
            }
            .navigationDestination(for: NotificationRoute.self) { route in
                switch route {
                case .automations:
                    AutomationsView()
                case .terminal(let project, let id):
                    NotificationTerminalDestination(projectName: project, terminalId: id)
                case .automation(let project, let id):
                    AutomationDetailView(project: project, jobId: id)
                case .weeklyRecap:
                    WeeklyRecapScreen()
                case .changes(let name):
                    if let p = model.projects.first(where: { $0.name == name }) {
                        GitReviewView(project: p)
                    }
                case .usage:
                    UsageScreen()
                case .stats:
                    StatsScreen()
                case .todos:
                    TodosScreen()
                case .messages:
                    MessagesScreen()
                case .reply(let project, let terminal):
                    ReplyScreen(project: project, terminal: terminal)
                }
            }
    }
}

/// On a phone the list opens everything in its own stack: these, a tab from its
/// row, and another machine's project. In two columns the detail column has them.
struct ProjectsStackDestinations: ViewModifier {
    let enabled: Bool
    @Binding var openTerminal: TerminalTarget?
    @Binding var visiting: MachineVisit?

    func body(content: Content) -> some View {
        if enabled {
            content
                .modifier(ProjectRoutes())
                .navigationDestination(item: $openTerminal) { target in
                    NotificationTerminalDestination(projectName: target.project, terminalId: target.terminalId)
                }
                .navigationDestination(item: $visiting) { MachineVisitScreen(visit: $0) }
        } else {
            content
        }
    }
}

/// iPad, an open iPhone Duo and other wide windows: the projects list stays as a
/// sidebar and what it opens goes beside it. `path` is the detail column's stack
/// over the selected project.
struct ProjectsSplitView: View {
    @Environment(AppModel.self) private var model
    @Binding var selection: String?
    @Binding var path: NavigationPath
    @AppStorage("projects.sidebarHidden") private var sidebarHidden = false
    @State private var visiting: MachineVisit?

    /// A hidden list still shows while there's nothing open beside it.
    private var listHidden: Bool {
        sidebarHidden && (selection != nil || !path.isEmpty || visiting != nil)
    }

    private var columns: Binding<NavigationSplitViewVisibility> {
        Binding(get: { listHidden ? .detailOnly : .all }, set: { now in
            // SwiftUI also writes back what's already showing, which isn't the reader's choice.
            let hide = now == .detailOnly
            if hide != listHidden { sidebarHidden = hide }
        })
    }

    /// Picking a project in the list starts its column afresh.
    private var picked: Binding<String?> {
        Binding(get: { selection }, set: { name in
            selection = name
            path = NavigationPath()
            visiting = nil
        })
    }

    private var opener: DetailOpener {
        DetailOpener(route: { route in
            visiting = nil
            var next = NavigationPath()
            next.append(route)
            switch route {
            case .terminal(let project, _), .changes(let project):
                guard selection != project else { path = next; return }
                selection = project
                // The column's root changes first; the screen goes over it after.
                DispatchQueue.main.async { path = next }
            default:
                path = next
            }
        }, visit: { visit in
            path = NavigationPath()
            visiting = visit
        })
    }

    var body: some View {
        NavigationSplitView(columnVisibility: columns) {
            ProjectsView(selection: picked)
                .environment(\.detailOpener, opener)
                .navigationSplitViewColumnWidth(min: 300, ideal: 360, max: 440)
        } detail: {
            NavigationStack(path: $path) {
                SplitDetailRoot(selection: selection)
                    .modifier(ProjectRoutes())
                    .navigationDestination(item: $visiting) { MachineVisitScreen(visit: $0) }
            }
        }
        .navigationSplitViewStyle(.balanced)
        .onChange(of: visiting) { _, now in if now == nil { model.leaveVisit() } }
        .onChange(of: model.visitSession == nil) { _, ended in if ended { visiting = nil } }
        .onChange(of: model.notificationOpens) { _, _ in visiting = nil }
        .onChange(of: model.projects.map(\.name)) { _, names in
            if let selection, !names.contains(selection) { self.selection = nil }
        }
    }
}

/// The detail column's first screen: the picked project, or a word on what goes here.
private struct SplitDetailRoot: View {
    @Environment(AppModel.self) private var model
    let selection: String?

    var body: some View {
        if let name = selection, let project = model.projects.first(where: { $0.name == name }) {
            ProjectDetail(project: project)
                .id(name)
        } else {
            ContentUnavailableView {
                Label("No project open", systemImage: "sidebar.left")
            } description: {
                Text("Pick a project for its tabs, changes and services.")
            }
            .background(Color(.systemGroupedBackground))
        }
    }
}
