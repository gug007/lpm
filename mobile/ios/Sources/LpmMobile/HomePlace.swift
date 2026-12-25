import SwiftUI

/// Where the app is: the tab showing, and how deep each one was left.
struct HomePlace {
    private(set) var tab = HomeTab.projects
    /// In two columns, the project beside the list; `projects` is what's over it.
    private(set) var picked: String?
    var projects = NavigationPath()
    var automations = NavigationPath()
    /// A copy removed from this device while it was beside the list, and its original
    /// that took its place.
    private var left: (copy: String, original: String)?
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
        left = nil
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
        left = nil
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
        left = nil
        automations = NavigationPath()
        todosVisit += 1
    }

    /// A projects path built for one layout means nothing in the other; the project
    /// picked beside the list stays open on its own.
    mutating func columnsChanged(two: Bool) {
        projects = NavigationPath()
        if !two, let picked { projects.append(picked) }
    }

    /// The Mac takes a copy off the list as it starts removing it, and lists it again
    /// when it couldn't. One in `removedHere`, by its name, gives way to its original.
    mutating func projectsChanged(_ names: [String], removedHere: [String: String] = [:]) {
        if let left, names.contains(left.copy) {
            if tab == .projects, picked == left.original, projects.isEmpty { picked = left.copy }
            self.left = nil
        }
        guard let picked, !names.contains(picked) else { return }
        guard let original = removedHere[picked], names.contains(original) else {
            self.picked = nil
            return
        }
        left = (picked, original)
        self.picked = original
        projects = NavigationPath()
    }

    private mutating func reset(_ tab: HomeTab) {
        switch tab {
        case .projects: projects = NavigationPath()
        case .automations: automations = NavigationPath()
        case .todos: todosVisit += 1
        }
    }
}
