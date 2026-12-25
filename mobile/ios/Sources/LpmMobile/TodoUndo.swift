import SwiftUI

extension TodosStore {
    /// Deletes it: it leaves the list at once but reaches the Mac only once the undo
    /// window passes, which another delete restarts, so Undo has nothing to put back.
    func remove(_ todo: TodoItem) {
        error = nil
        removing.append(todo)
        removal.restart { [weak self] in self?.finishRemoving() }
    }

    func undoRemove() {
        removal.cancel()
        removing = []
    }

    /// Sends the deletes still waiting on their undo now.
    func finishRemoving() {
        let gone = removing.map(\.id)
        undoRemove()
        gone.forEach(sendRemove)
    }

    /// What the undo bar says while a delete waits.
    var removingMessage: String? {
        guard let last = removing.last else { return nil }
        return removing.count == 1 ? "Deleted “\(last.title)”" : "Deleted \(removing.count) to-dos"
    }
}

extension View {
    /// Undo for a to-do just deleted, at the bottom of the screen.
    func todoUndoBar(_ store: TodosStore) -> some View {
        safeAreaInset(edge: .bottom) {
            UndoBar(message: store.removingMessage) { store.undoRemove() }
        }
    }
}
