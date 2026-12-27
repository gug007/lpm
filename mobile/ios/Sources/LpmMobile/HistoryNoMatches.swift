import SwiftUI

/// What a search that found nothing in its project matches in all of them, counted as the
/// first page of that search lists them.
struct HistoryElsewhere: Equatable {
    let search: String
    let count: Int
    let more: Bool

    /// The way there from the empty search.
    var label: String {
        count == 1 && !more ? "Show 1 match in another project"
            : "Show \(count)\(more ? "+" : "") matches in other projects"
    }
}

/// A History search that found nothing, with the way to its matches in the other projects.
struct HistoryNoMatches: View {
    let search: String
    /// Only one project's prompts were searched.
    let inProject: Bool
    /// Nil until the other projects were searched too.
    let elsewhere: HistoryElsewhere?
    let onShowAll: () -> Void

    private var hint: String {
        let here = inProject && elsewhere?.count != 0
        if HistorySearch.terms(search).count > 1 {
            return here ? "Nothing in this project has all of these words."
                : "Nothing has all of these words. Try fewer of them."
        }
        return here ? "Nothing in this project matches “\(search)”."
            : "Nothing matches “\(search)”. Try a different search."
    }

    var body: some View {
        ContentUnavailableView {
            Label("No matching messages", systemImage: "magnifyingglass")
        } description: {
            Text(hint)
        } actions: {
            if inProject, let elsewhere, elsewhere.count > 0 {
                Button(elsewhere.label, action: onShowAll)
                    .buttonStyle(.bordered)
            }
        }
    }
}
