import UIKit

/// What is written in a chat but not sent yet: its text and the files picked for it,
/// some still on their way in from Photos or Files.
@Observable @MainActor
final class NoteDraft {
    var text = "" { didSet { changed?(!isEmpty) } }
    var files: [PendingNoteAttachment] = [] { didSet { changed?(!isEmpty) } }
    /// Why a file was turned away, for the composer to say once its chat is open.
    var toast: ComposerToast?

    @ObservationIgnored fileprivate var changed: ((Bool) -> Void)?
    /// What the note being sent took from here.
    @ObservationIgnored private var sending: (text: String, files: [UUID]) = ("", [])

    var hasText: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    var isEmpty: Bool { !hasText && files.isEmpty }

    /// The files ready to send, remembering what goes with them until the Mac has it.
    func beginSending() -> [NoteAttachmentDraft] {
        let ready = files.filter { $0.data != nil }
        sending = (text, ready.map(\.id))
        return ready.compactMap { file in
            file.data.map { NoteAttachmentDraft(name: file.name, mimeType: file.mimeType, data: $0) }
        }
    }

    /// Lets go of what the Mac now has, and of nothing written since: a failed send or
    /// a dropped link never swallows a word.
    func accepted(text sentText: Bool, files count: Int) {
        if sentText, text.hasPrefix(sending.text) {
            let rest = text.dropFirst(sending.text.count)
            text = String(rest.drop(while: \.isWhitespace))
        }
        let sent = Set(sending.files.prefix(count))
        sending.files.removeFirst(min(count, sending.files.count))
        files.removeAll { sent.contains($0.id) }
    }

    // MARK: files

    func reserve(name: String, mimeType: String) -> UUID {
        let file = PendingNoteAttachment(name: name, mimeType: mimeType)
        files.append(file)
        return file.id
    }

    func fill(_ id: UUID, data: Data, thumbnail: UIImage?) {
        guard data.count <= NoteAttachmentStore.byteLimit else { return refuse(id) }
        guard let index = files.firstIndex(where: { $0.id == id }) else { return }
        files[index].data = data
        files[index].thumbnail = thumbnail
    }

    func drop(_ id: UUID) {
        files.removeAll { $0.id == id }
    }

    private func refuse(_ id: UUID) {
        drop(id)
        Haptics.error()
        toast = ComposerToast(text: "That file is too large to send from your phone. Add it from your Mac instead.")
    }

    fileprivate func clear() {
        text = ""
        files = []
        toast = nil
    }
}

/// A file queued for the next note. Bytes stay in memory until the note is sent.
struct PendingNoteAttachment: Identifiable {
    let id = UUID()
    let name: String
    let mimeType: String
    var data: Data?
    var thumbnail: UIImage?
}

/// The drafts of every chat, for as long as the app runs. Kept outside the notes store,
/// which starts over when the phone turns to another Mac, and only in memory: a draft can
/// hold a password, and no note's text is ever written to the phone's disk.
@Observable @MainActor
final class NoteDraftStore {
    static let shared = NoteDraftStore()

    /// The chats with something written. Apart from the drafts themselves, so a list
    /// that marks them doesn't redraw on every letter.
    private var written: Set<String> = []
    @ObservationIgnored private var drafts: [String: NoteDraft] = [:]

    func draft(_ mac: String?, _ project: String, chatId: String) -> NoteDraft {
        let key = Self.key(mac, project, chatId)
        if let draft = drafts[key] { return draft }
        let draft = NoteDraft()
        draft.changed = { [weak self] has in self?.mark(key, has) }
        drafts[key] = draft
        return draft
    }

    func has(_ mac: String?, _ project: String, chatId: String) -> Bool {
        written.contains(Self.key(mac, project, chatId))
    }

    /// The chat is gone, and what was written in it with it.
    func drop(_ mac: String?, _ project: String, chatId: String) {
        drafts.removeValue(forKey: Self.key(mac, project, chatId))?.clear()
    }

    /// The Mac was removed from the phone, and the machines opened through it with it.
    func forget(_ mac: String) {
        for key in drafts.keys where key.hasPrefix(mac + "\n") || key.hasPrefix(mac + "/") {
            drafts.removeValue(forKey: key)?.clear()
        }
    }

    private func mark(_ key: String, _ has: Bool) {
        if has { if !written.contains(key) { written.insert(key) } } else if written.contains(key) { written.remove(key) }
    }

    private static func key(_ mac: String?, _ project: String, _ chatId: String) -> String {
        "\(mac ?? "")\n\(project)\n\(chatId)"
    }
}

extension MacRecord {
    /// What its drafts are kept under: a machine opened through a Mac gets a new local id
    /// with every visit.
    var draftsId: String { via.map { "\($0.macId.uuidString)/\($0.slug)" } ?? localId.uuidString }
}

extension NotesStore {
    func draft(_ project: String, chatId: String) -> NoteDraft {
        NoteDraftStore.shared.draft(model?.activeRecord?.draftsId, project, chatId: chatId)
    }

    func hasDraft(_ project: String, chatId: String) -> Bool {
        NoteDraftStore.shared.has(model?.activeRecord?.draftsId, project, chatId: chatId)
    }
}
