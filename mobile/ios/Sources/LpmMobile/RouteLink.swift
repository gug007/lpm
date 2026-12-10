import SwiftUI

/// Opens a screen: pushed on the stack it's in, or beside the projects list when
/// it's the sidebar of two columns.
struct RouteLink<Label: View>: View {
    @Environment(\.detailOpener) private var opener
    let route: NotificationRoute
    @ViewBuilder let label: () -> Label

    init(_ route: NotificationRoute, @ViewBuilder label: @escaping () -> Label) {
        self.route = route
        self.label = label
    }

    var body: some View {
        if let opener {
            Button { opener.route(route) } label: { label() }
        } else {
            NavigationLink(value: route) { label() }
        }
    }
}
