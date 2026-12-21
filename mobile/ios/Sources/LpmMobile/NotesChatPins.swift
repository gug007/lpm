import Foundation

extension NoteChat {
    /// The Mac's list order: pinned chats first, each group most recently updated
    /// first, ids breaking a tie as its query does.
    static func ordered(_ chats: [NoteChat]) -> [NoteChat] {
        chats.sorted {
            if $0.pinned != $1.pinned { return $0.pinned }
            if $0.updatedAt != $1.updatedAt { return $0.updatedAt > $1.updatedAt }
            return $0.id < $1.id
        }
    }

    func with(pinned: Bool? = nil, updatedAt: Int? = nil) -> NoteChat {
        NoteChat(["id": id, "title": title, "createdAt": createdAt,
                  "updatedAt": updatedAt ?? self.updatedAt, "pinned": pinned ?? self.pinned])
    }
}

extension Wire {
    static func notesPinChat(project: String, chatId: String, pinned: Bool) -> String {
        json(["t": "notesPinChat", "project": project, "chatId": chatId, "pinned": pinned])
    }
}

extension NotesStore {
    /// An older Mac never answers `notesPinChat`, so the action isn't offered there.
    var canPinChats: Bool {
        model?.client?.hostFeatures.contains(LpmClient.notesPinFeature) == true
    }

    func setChatPinned(_ project: String, chatId: String, pinned: Bool) {
        let k = key(project, chatId)
        guard !chatMutating.contains(k) else { return }
        chatMutating.insert(k)
        chatError[project] = nil
        model?.client?.notesPinChat(project: project, chatId: chatId, pinned: pinned)
        armTimeout("pinChat", k, seconds: 30) { [weak self] in
            guard let self, self.chatMutating.remove(k) != nil else { return }
            self.chatError[project] = pinned ? "Pinning the chat timed out. Try again."
                : "Unpinning the chat timed out. Try again."
        }
    }

    func finishPinChat(_ project: String, chatId: String, pinned: Bool, error: String?) {
        let k = key(project, chatId)
        clearTimeout("pinChat", k)
        chatMutating.remove(k)
        if let error { chatError[project] = error; return }
        reorderChats(project) { $0.id == chatId ? $0.with(pinned: pinned) : $0 }
    }

    /// A note just went into this chat, so it is the newest of its group.
    func touchChat(_ project: String, chatId: String, at ts: Int) {
        reorderChats(project) { $0.id == chatId ? $0.with(updatedAt: max($0.updatedAt, ts)) : $0 }
    }

    private func reorderChats(_ project: String, _ change: (NoteChat) -> NoteChat) {
        guard let list = chats[project] else { return }
        chats[project] = NoteChat.ordered(list.map(change))
    }
}
