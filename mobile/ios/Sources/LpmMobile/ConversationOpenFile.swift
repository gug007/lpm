import SwiftUI

/// Opens a file of a tab's chat at a line of it. The same for as long as the tab is, so
/// the rows reading it aren't drawn again.
struct OpenConversationFile: Equatable {
    let terminal: String
    let open: (String, Int) -> Void

    func callAsFunction(_ path: String, at line: Int) { open(path, line) }

    static func == (a: Self, b: Self) -> Bool { a.terminal == b.terminal }
}

extension EnvironmentValues {
    /// Nil where a file only opens at its top.
    @Entry var openConversationFile: OpenConversationFile? = nil
}

extension [ConversationPart] {
    /// Where an edit first changed its file: 0, the top, when its parts don't say.
    var changedLine: Int {
        guard let diff = first(where: { $0.style == .diff }) else { return 0 }
        return ParsedDiff.firstChangedLine(diff.held)
    }
}
