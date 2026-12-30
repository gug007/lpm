import UIKit

/// What the menu over words selected in an answer offers before the system's own
/// Copy, as the desktop's bar over them does: quoting just those, asking about them
/// in a fork, so the chat stays on its task, and keeping them as a to-do.
struct ConversationSelectionOffers {
    let onQuote: (String) -> Void
    /// Nil for an agent that can't fork.
    var onAskAside: ((String) -> Void)?
    /// Nil on a Mac without to-dos.
    var onTodo: ((String) -> Void)?

    @MainActor
    func menu(for range: NSRange, in view: UITextView, before system: [UIMenuElement]) -> UIMenu? {
        let all = view.text as NSString
        guard NSMaxRange(range) <= all.length else { return nil }
        let words = all.substring(with: range).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty else { return nil }
        var offers = [offer("Quote", "quote.closing", in: view) { onQuote(words) }]
        if let onAskAside {
            offers.append(offer("Ask Aside", "arrow.triangle.branch", in: view) { onAskAside(words) })
        }
        if let onTodo { offers.append(offer("To-do", "checklist", in: view) { onTodo(words) }) }
        return UIMenu(children: offers + system)
    }

    @MainActor
    private func offer(_ title: String, _ icon: String, in view: UITextView, _ take: @escaping () -> Void) -> UIAction {
        UIAction(title: title, image: UIImage(systemName: icon)) { [weak view] _ in
            view?.selectedTextRange = nil
            Haptics.tap()
            take()
        }
    }
}

/// Each line of `text` quoted, ready for the reply under it.
func quotedLines(_ text: String) -> String {
    text.split(separator: "\n", omittingEmptySubsequences: false)
        .map { $0.isEmpty ? ">" : "> " + $0 }
        .joined(separator: "\n") + "\n\n"
}
