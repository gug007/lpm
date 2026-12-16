import SwiftUI

/// Where the app is: the tab showing, and how deep each one was left.
struct HomePlace {
    private(set) var tab = HomeTab.projects
    /// In two columns, the project beside the list; `projects` is what's over it.
    private(set) var picked: String?
    var projects = NavigationPath()
    var automations = NavigationPath()
    /// The To-dos tab's screens aren't in a path: a new one of these starts it afresh.
    private(set) var todosVisit = 0

    var sidebarPick: SidebarPick? {
        tab == .projects ? picked.map(SidebarPick.project) : .tab(tab)
    }

    /// Nothing but the list itself is open.
    var atProjects: Bool { tab == .projects && picked == nil && projects.isEmpty }

    /// From the bottom bar: the tab as it was left.
    mutating func select(_ tab: HomeTab) { self.tab = tab }

    /// From the sidebar: what's picked starts its column afresh.
    mutating func pick(_ pick: SidebarPick?) {
        switch pick {
        case .tab(let tab):
            self.tab = tab
            reset(tab)
        case .project(let name):
            tab = .projects
            picked = name
            projects = NavigationPath()
        case nil:
            tab = .projects
            picked = nil
            projects = NavigationPath()
        }
    }

    /// A project with what's over it, or a screen of its own, as a notification, a
    /// widget or a shortcut asks for. `offTerminal` is a jump from an open terminal:
    /// left under another tab it would go on streaming and stay held by this phone.
    mutating func open(project: String? = nil, _ routes: [NotificationRoute] = [],
                       twoColumns: Bool, offTerminal: Bool = false) {
        let from = tab
        if case .automation = routes.first {
            tab = .automations
            automations = NavigationPath(routes)
        } else {
            tab = .projects
            picked = twoColumns ? project : picked
            projects = NavigationPath()
            if !twoColumns, let project { projects.append(project) }
            for route in routes { projects.append(route) }
        }
        if offTerminal, from != tab { reset(from) }
    }

    /// Every tab but the projects list shows one Mac's things by name.
    mutating func macChanged() {
        automations = NavigationPath()
        todosVisit += 1
    }

    /// A projects path built for one layout means nothing in the other; the project
    /// picked beside the list stays open on its own.
    mutating func columnsChanged(two: Bool) {
        projects = NavigationPath()
        if !two, let picked { projects.append(picked) }
    }

    mutating func projectsChanged(_ names: [String]) {
        if let picked, !names.contains(picked) { self.picked = nil }
    }

    private mutating func reset(_ tab: HomeTab) {
        switch tab {
        case .projects: projects = NavigationPath()
        case .automations: automations = NavigationPath()
        case .todos: todosVisit += 1
        }
    }
}
