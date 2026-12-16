import SwiftUI

/// A phone's first level: Projects, Automations and To-dos in the bottom bar, each
/// with its own stack of screens.
struct HomeTabs: View {
    @Environment(AppModel.self) private var model
    @Binding var place: HomePlace
    /// The tabs whose screen on top has the bottom edge for itself.
    @State private var covered: Set<HomeTab> = []

    var body: some View {
        TabView(selection: Binding(get: { place.tab }, set: { place.select($0) })) {
            ForEach(model.homeTabs, id: \.self) { tab in
                HomeTabStack(tab: tab, place: $place, barHidden: tab != place.tab && covered.contains(place.tab))
                    .onPreferenceChange(OwnsBottomEdgeKey.self) { owned in
                        if owned { covered.insert(tab) } else { covered.remove(tab) }
                    }
                    .tabItem { Label(tab.title, systemImage: tab.systemImage) }
                    .badge(model.homeCount(tab))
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
    /// A jump from an open terminal closes it under the new tab, and SwiftUI would
    /// bring the bar back for the screen left here, over one there that hides it.
    var barHidden = false

    var body: some View {
        switch tab {
        case .projects:
            NavigationStack(path: $place.projects) { ProjectsView().toolbar(bar, for: .tabBar) }
        case .automations:
            NavigationStack(path: $place.automations) {
                AutomationsView().modifier(ProjectRoutes()).toolbar(bar, for: .tabBar)
            }
            .id(model.activeMacId)
        case .todos:
            NavigationStack { TodosScreen().toolbar(bar, for: .tabBar) }
                .id("\(model.activeMacId?.uuidString ?? "")-\(place.todosVisit)")
        }
    }

    private var bar: Visibility { barHidden ? .hidden : .automatic }
}
