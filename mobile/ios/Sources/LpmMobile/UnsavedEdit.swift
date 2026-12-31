import SwiftUI

/// What leaving an edit that isn't saved asks: save it, let it go, or stay. The
/// desktop's UnsavedChangesDialog.
struct UnsavedEdit: Equatable {
    /// What the edit is of, as its list shows it, or nil for one never saved.
    let name: String?
    /// What a new one is called in the title: "skill", "server".
    let noun: String
    /// Why it can't be saved yet, which leaves Save out.
    let blocked: String?

    private var what: String { name.map { "your changes to \($0)" } ?? "the new \(noun)" }

    var title: String { "\(blocked == nil ? "Save" : "Discard") \(what)?" }

    var message: String {
        if let blocked {
            let stop = blocked.last.map { ".!?".contains($0) } == true ? "" : "."
            return "\(name == nil ? "It" : "They") can't be saved yet. \(blocked)\(stop)"
        }
        return name == nil ? "If you don't, it's lost." : "If you don't, they're lost."
    }
}

extension View {
    /// Keeps `edit` until it's saved or let go: while there is one its sheet can't be
    /// swiped away, which calls `onSwipe` instead, and `asking` asks what to do with it.
    /// `onSave` closes the form only once the save worked.
    func asksToSave(_ edit: UnsavedEdit?, busy: Bool, asking: Binding<Bool>, onSwipe: @escaping () -> Void,
                    onDiscard: @escaping () -> Void, onSave: @escaping () -> Void) -> some View {
        interactiveDismissDisabled(busy || edit != nil)
            .background { RefusedSwipe { if !busy { onSwipe() } }.accessibilityHidden(true) }
            .alert(edit?.title ?? "", isPresented: asking, presenting: edit) { edit in
                if edit.blocked == nil { Button("Save", action: onSave) }
                Button("Discard", role: .destructive, action: onDiscard)
                Button("Cancel", role: .cancel) {}
            } message: { Text($0.message) }
    }
}
