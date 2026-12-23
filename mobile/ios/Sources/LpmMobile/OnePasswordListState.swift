import SwiftUI

/// What stands in for one of 1Password's lists while it isn't there to show.
struct OnePasswordListState: View {
    let loaded: Bool
    let empty: Bool
    let error: String?
    let waiting: String
    let none: String
    let retry: () -> Void

    var body: some View {
        if let error {
            ContentUnavailableView {
                Label("Can’t Open 1Password", systemImage: "lock")
            } description: {
                Text(error)
            } actions: {
                Button("Try Again", action: retry).buttonStyle(.borderedProminent)
            }
        } else if !loaded {
            ProgressView(waiting)
        } else if empty {
            ContentUnavailableView(none, systemImage: "magnifyingglass")
        }
    }
}
