import SwiftUI

/// In two columns there's no bottom bar: Automations and To-dos lead the projects
/// list and open beside it.
struct HomeSidebarRows: View {
    @Environment(AppModel.self) private var model
    @Binding var selection: SidebarPick?

    var body: some View {
        Section {
            ForEach(model.homeTabs.filter { $0 != .projects }, id: \.self) { tab in
                Button { selection = .tab(tab) } label: {
                    Label(tab.title, systemImage: tab.systemImage)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .badge(model.homeCount(tab))
                .tag(SidebarPick.tab(tab))
            }
        }
    }
}
