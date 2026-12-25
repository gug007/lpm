import SwiftUI

/// A note deleted here: out of sight at once, though the Mac hears later.
struct DeletedNote: Equatable {
    let project: String
    let chatId: String
    let id: String
}

extension NotesStore {
    /// Deletes it: it leaves the chat at once but reaches the Mac only once the undo
    /// window passes, which another delete restarts, so Undo has nothing to put back.
    func remove(_ project: String, _ note: NoteMessage) {
        guard !isDeleted(project, id: note.id) else { return }
        noteError[key(project, note.id)] = nil
        deleting.append(DeletedNote(project: project, chatId: note.chatId, id: note.id))
        deletion.restart { [weak self] in self?.finishDeleting() }
    }

    func undoDelete() {
        deletion.cancel()
        deleting = []
    }

    /// Sends the deletes still waiting on their undo now.
    func finishDeleting() {
        let gone = deleting
        undoDelete()
        gone.forEach(sendDelete)
    }

    /// Whether a note is deleted here, whatever the Mac still lists.
    func isDeleted(_ project: String, id: String) -> Bool {
        deletesSent[key(project, id)] != nil || deleting.contains { $0.project == project && $0.id == id }
    }

    /// What the undo bar says while a delete waits.
    var deletingMessage: String? {
        switch deleting.count {
        case 0: nil
        case 1: "Note deleted"
        case let count: "\(count) notes deleted"
        }
    }

    func finishDeleteNote(_ project: String, id: String, error: String?) {
        let k = key(project, id)
        clearTimeout("deleteNote", k)
        let note = deletesSent.removeValue(forKey: k)
        if let error, !Self.alreadyGone(error) {
            deleteFailed(project, id: id, chatId: note?.chatId, error)
            return
        }
        for mk in Array(messages.keys) where mk.hasPrefix(project + "\n") {
            messages[mk]?.removeAll { $0.id == id }
        }
        search.removeHit(project, id: id)
    }

    /// The answer to these went with the connection, so nobody knows if the Mac heard.
    /// Asking twice does no harm.
    func resendDeletes() {
        deletesSent.values.forEach(sendDelete)
    }

    private func sendDelete(_ note: DeletedNote) {
        let k = key(note.project, note.id)
        deletesSent[k] = note
        model?.client?.notesDeleteMessage(project: note.project, id: note.id)
        armTimeout("deleteNote", k, seconds: 30) { [weak self] in
            guard let self, self.deletesSent.removeValue(forKey: k) != nil else { return }
            self.deleteFailed(note.project, id: note.id, chatId: note.chatId,
                              "Deleting the note timed out. Try again.")
        }
    }

    /// The note is back in its chat; what went wrong is said there, or on the list of
    /// chats when that chat isn't open.
    private func deleteFailed(_ project: String, id: String, chatId: String?, _ message: String) {
        Haptics.error()
        if let chatId, activeChat[project] != chatId {
            chatError[project] = message
        } else {
            noteError[key(project, id)] = message
        }
    }

    /// Deleted on the Mac or another phone meanwhile, or with its chat.
    private static func alreadyGone(_ error: String) -> Bool { error.contains("no rows in result set") }
}

extension View {
    /// Undo for a note just deleted, at the bottom of the screen.
    func noteUndoBar(_ notes: NotesStore) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            UndoBar(message: notes.deletingMessage, id: notes.deleting.count) { notes.undoDelete() }
        }
    }
}
