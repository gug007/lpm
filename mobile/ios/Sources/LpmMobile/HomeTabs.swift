import SwiftUI

/// A phone's first level: Projects, Automations and To-dos in the bottom bar, each
/// with its own stack of screens. Before iOS 26 the bar is the TabView's own.
struct HomeTabs: View {
    @Environment(AppModel.self) private var model
    @Binding var place: HomePlace
    /// The tabs whose screen on top has the bottom edge for itself.
    @State private var covered: Set<HomeTab> = []
    @State private var plain: Set<HomeTab> = []
    @State private var rooms = Dictionary(uniqueKeysWithValues: HomeTab.allCases.map { ($0, HomeBarRoom()) })

    var body: some View {
        if #available(iOS 26.0, *) {
            tabs { HomeTabStack(tab: $0, place: $place, barHidden: true, room: rooms[$0]) }
                .modifier(HomeFloatingBar(place: $place, covered: covered, plain: plain, rooms: rooms))
        } else {
            tabs { HomeTabStack(tab: $0, place: $place, barHidden: $0 != place.tab && covered.contains(place.tab)) }
        }
    }

    private func tabs(_ stack: @escaping (HomeTab) -> HomeTabStack) -> some View {
        TabView(selection: Binding(get: { place.tab }, set: { place.select($0) })) {
            ForEach(model.homeTabs, id: \.self) { tab in
                stack(tab)
                    .onPreferenceChange(OwnsBottomEdgeKey.self) { owned in
                        if owned { covered.insert(tab) } else { covered.remove(tab) }
                    }
                    .onPreferenceChange(PlainGroundKey.self) { isPlain in
                        if isPlain == true { plain.insert(tab) } else { plain.remove(tab) }
                    }
                    .tabItem { Image(systemName: tab.systemImage).accessibilityLabel(tab.title) }
                    .tag(tab)
            }
        }
    }
}

/// One tab's stack. Automations and To-dos belong to the Mac, so another Mac
/// starts them afresh.
struct HomeTabStack: View {
    @Environment(AppModel.self) private var model
    let tab: HomeTab
    @Binding var place: HomePlace
    /// The TabView's bar: gone for good under the floating one. Elsewhere, a jump from an
    /// open terminal closes it under the new tab, and SwiftUI would bring the bar back
    /// for the screen left here, over one there that hides it.
    var barHidden = false
    /// Kept for the floating bar, when that's the one up.
    var room: HomeBarRoom?

    var body: some View {
        switch tab {
        case .projects:
            NavigationStack(path: $place.projects) { ProjectsView().keepsHomeBarRoom(room).toolbar(bar, for: .tabBar) }
        case .automations:
            NavigationStack(path: $place.automations) {
                AutomationsView().modifier(ProjectRoutes()).keepsHomeBarRoom(room).toolbar(bar, for: .tabBar)
            }
            .id(model.activeMacId)
        case .todos:
            NavigationStack { TodosScreen().keepsHomeBarRoom(room).toolbar(bar, for: .tabBar) }
                .id("\(model.activeMacId?.uuidString ?? "")-\(place.todosVisit)")
        }
    }

    private var bar: Visibility { barHidden ? .hidden : .automatic }
}
