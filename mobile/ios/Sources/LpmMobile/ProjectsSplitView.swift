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
                case .messages:
                    MessagesScreen()
                }
            }
    }
}

/// On a phone the list opens everything in its own stack: these, a tab from its
/// row, and another machine's project. In two columns the detail column has them.
struct ProjectsStackDestinations: ViewModifier {
    let enabled: Bool
    @Binding var openTerminal: TerminalTarget?
    @Binding var openAutomation: AutomationAtWork?
    @Binding var visiting: MachineVisit?

    func body(content: Content) -> some View {
        if enabled {
            content
                .modifier(ProjectRoutes())
                .navigationDestination(item: $openTerminal) { target in
                    NotificationTerminalDestination(projectName: target.project, terminalId: target.terminalId)
                }
                .navigationDestination(item: $openAutomation) { line in
                    AutomationDetailView(project: line.project, jobId: line.jobId)
                }
                .navigationDestination(item: $visiting) { MachineVisitScreen(visit: $0) }
        } else {
            content
        }
    }
}

/// iPad, an open iPhone Duo and other wide windows: the projects list stays as a
/// sidebar, with Automations and To-dos at its top, and what it opens goes beside it.
struct ProjectsSplitView: View {
    @Environment(AppModel.self) private var model
    @Binding var place: HomePlace
    @AppStorage("projects.sidebarHidden") private var sidebarHidden = false
    @State private var visiting: MachineVisit?

    /// A hidden list still shows while there's nothing open beside it.
    private var listHidden: Bool {
        sidebarHidden && (!place.atProjects || visiting != nil)
    }

    private var columns: Binding<NavigationSplitViewVisibility> {
        Binding(get: { listHidden ? .detailOnly : .all }, set: { now in
            // SwiftUI also writes back what's already showing, which isn't the reader's choice.
            let hide = now == .detailOnly
            if hide != listHidden { sidebarHidden = hide }
        })
    }

    private var picked: Binding<SidebarPick?> {
        Binding(get: { place.sidebarPick }, set: { pick in
            place.pick(pick)
            visiting = nil
        })
    }

    private var opener: DetailOpener {
        DetailOpener(route: { route in
            visiting = nil
            switch route {
            case .terminal(let project, _), .changes(let project):
                over(project) { place.projects = NavigationPath([route]) }
            default:
                over(place.picked) { place.projects = NavigationPath([route]) }
            }
        }, visit: { visit in
            place.projects = NavigationPath()
            over(place.picked) { visiting = visit }
        })
    }

    /// Opens a screen over `project`. When that isn't the column's root yet, the root
    /// changes first and the screen goes over it after.
    private func over(_ project: String?, _ open: @escaping () -> Void) {
        guard place.tab != .projects || place.picked != project else { return open() }
        place.pick(project.map(SidebarPick.project))
        DispatchQueue.main.async(execute: open)
    }

    var body: some View {
        NavigationSplitView(columnVisibility: columns) {
            ProjectsView(selection: picked)
                .environment(\.detailOpener, opener)
                .navigationSplitViewColumnWidth(min: 300, ideal: 360, max: 440)
        } detail: {
            if place.tab == .projects {
                NavigationStack(path: $place.projects) {
                    SplitDetailRoot(selection: place.picked)
                        .modifier(ProjectRoutes())
                        .navigationDestination(item: $visiting) { MachineVisitScreen(visit: $0) }
                }
            } else {
                HomeTabStack(tab: place.tab, place: $place)
            }
        }
        .navigationSplitViewStyle(.balanced)
        .onChange(of: visiting) { _, now in if now == nil { model.leaveVisit() } }
        .onChange(of: model.visitSession == nil) { _, ended in if ended { visiting = nil } }
        .onChange(of: model.notificationOpens) { _, _ in visiting = nil }
        .onChange(of: model.projects.map(\.name)) { _, names in
            place.projectsChanged(names, removedHere: model.removedHere)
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
