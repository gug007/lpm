import SwiftUI

/// Over a list of issues with none to show: loading, why they couldn't be read, or none.
struct RepoIssuesPlaceholder: View {
    let issues: [RepoIssue]?
    let error: String?
    let query: String
    /// How many the list shows.
    let shown: Int

    var body: some View {
        if let issues {
            if issues.isEmpty {
                ContentUnavailableView("No Open Issues", systemImage: "smallcircle.filled.circle",
                                       description: Text("Issues opened on this repository show here."))
            } else if shown == 0 {
                ContentUnavailableView.search(text: query)
            }
        } else if let error {
            ContentUnavailableView("Couldn't Read the Issues", systemImage: "exclamationmark.triangle",
                                   description: Text(error))
        } else {
            ProgressView()
        }
    }
}
