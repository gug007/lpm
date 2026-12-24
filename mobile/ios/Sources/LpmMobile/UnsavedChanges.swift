import SwiftUI

extension View {
    /// Keeps a form's changes until they're saved: its sheet can't be swiped away while
    /// there are any, and `asking`, set by Cancel, asks before `onDiscard` drops them.
    func keepsUnsaved(_ unsaved: Bool, busy: Bool, asking: Binding<Bool>,
                      onDiscard: @escaping () -> Void) -> some View {
        interactiveDismissDisabled(busy || unsaved)
            .confirmationDialog("Discard changes?", isPresented: asking, titleVisibility: .visible) {
                Button("Discard", role: .destructive, action: onDiscard)
                Button("Keep Editing", role: .cancel) {}
            }
    }
}
