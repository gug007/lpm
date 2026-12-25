import SwiftUI

extension View {
    /// The search field over a project's memory sessions, which also asks the Mac
    /// about their whole text a moment after the typing stops.
    func memorySearchable(_ project: String, query: Binding<String>, sessions: Int, prompt: String) -> some View {
        modifier(MemorySearchField(project: project, query: query,
                                   enabled: sessions >= MemorySearch.from || !query.wrappedValue.isEmpty,
                                   prompt: prompt))
    }
}

private struct MemorySearchField: ViewModifier {
    @Environment(AppModel.self) private var model

    let project: String
    @Binding var query: String
    let enabled: Bool
    let prompt: String

    /// `.searchable` can't be applied conditionally inline without changing the view's
    /// identity on every list mutation, which drops the field mid-keystroke.
    @ViewBuilder
    func body(content: Content) -> some View {
        if enabled {
            content
                .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: prompt)
                .task(id: query) {
                    if !query.isEmpty { try? await Task.sleep(nanoseconds: 300_000_000) }
                    guard !Task.isCancelled else { return }
                    model.memory.search.ask(project, query)
                }
        } else {
            content
        }
    }
}

/// The line of its text a session was found by, the words searched for standing out.
struct MemoryFoundLine: View {
    let line: String
    let query: String

    var body: some View {
        Text(marked)
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(2)
    }

    private var marked: AttributedString {
        var text = AttributedString(line)
        for word in MemorySearch.words(query) {
            var rest = text.startIndex..<text.endIndex
            while let match = text[rest].range(of: word, options: .caseInsensitive) {
                text[match].foregroundColor = .primary
                text[match].font = .caption.bold()
                rest = match.upperBound..<text.endIndex
            }
        }
        return text
    }
}

/// What a search over memory sessions says when it lists nothing.
struct MemorySearchEmpty: View {
    @Environment(AppModel.self) private var model

    let project: String
    let query: String

    var body: some View {
        if model.memory.search.searching(project, query) {
            ProgressView()
        } else if let error = model.memory.search.error(project, query) {
            ContentUnavailableView("Search failed", systemImage: "exclamationmark.triangle",
                                   description: Text(error))
        } else {
            ContentUnavailableView {
                Label("No results", systemImage: "magnifyingglass")
            } description: {
                Text("No session matches “\(query.trimmingCharacters(in: .whitespacesAndNewlines))”.")
            }
        }
    }
}
