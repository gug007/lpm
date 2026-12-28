import SwiftUI

/// The first level's places: the bottom bar on a phone, the first rows of the
/// projects list beside two columns.
enum HomeTab: Int, CaseIterable {
    case projects, automations, todos

    var title: String {
        switch self {
        case .projects: return "Projects"
        case .automations: return "Automations"
        case .todos: return "To-dos"
        }
    }

    var systemImage: String {
        switch self {
        case .projects: return "folder"
        case .automations: return "clock.arrow.circlepath"
        case .todos: return "checklist"
        }
    }

    var selectedSystemImage: String { self == .projects ? "folder.fill" : systemImage }
}

/// What's picked in the sidebar of two columns.
enum SidebarPick: Hashable {
    case project(String)
    case tab(HomeTab)
}

extension AppModel {
    /// A Mac that has answered without to-dos gets no tab for them.
    var homeTabs: [HomeTab] { todos.unsupported ? [.projects, .automations] : HomeTab.allCases }

    func homeCount(_ tab: HomeTab) -> Int {
        switch tab {
        case .projects: return 0
        case .automations: return automationsUnread
        case .todos: return todos.openCount
        }
    }
}

/// Set by the screen on top when the bottom edge is its own.
struct OwnsBottomEdgeKey: PreferenceKey {
    static let defaultValue = false
    static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

extension View {
    /// For a screen whose own bar or composer has the bottom edge: the tabs make way.
    func ownsBottomEdge() -> some View {
        toolbar(.hidden, for: .tabBar)
            .preference(key: OwnsBottomEdgeKey.self, value: true)
    }
}
