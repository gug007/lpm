import Foundation

/// What this iPhone has told about one Mac's updates: the release it last saw
/// there, and the update nobody has read about yet, which leaving the app or
/// another update doesn't lose. The Mac's own window keeps the same
/// (`updateNote.ts`).
struct MacUpdateNotes {
    let mac: String
    var defaults = UserDefaults.standard

    private var seenKey: String { "macUpdate.seen.\(mac)" }
    private var unreadKey: String { "macUpdate.note.\(mac)" }

    /// The release the Mac ran when it last answered here; nil on a phone that
    /// never heard from it.
    var seen: String? {
        get { defaults.string(forKey: seenKey) }
        nonmutating set { defaults.set(newValue, forKey: seenKey) }
    }

    private(set) var unread: LandedUpdate? {
        get { defaults.data(forKey: unreadKey).flatMap { try? JSONDecoder().decode(LandedUpdate.self, from: $0) } }
        nonmutating set { defaults.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: unreadKey) }
    }

    /// The unread note, while the Mac still runs the release it's about.
    func unread(on version: String?) -> LandedUpdate? {
        unread.flatMap { $0.to == version ? $0 : nil }
    }

    /// The note to keep up until it's closed for the update the Mac says it came
    /// back from; nil when this phone told it before, watched it stop nothing, or
    /// hears from this Mac for the first time.
    func take(_ landed: LandedUpdate, watched: Bool) -> LandedUpdate? {
        guard seen != landed.to, watched || seen != nil else { return nil }
        let note = landed.joined(to: unread)
        guard !watched || unread != nil || note.stoppedWork else { return nil }
        unread = note
        return note
    }

    func markRead() {
        unread = nil
    }
}

extension LandedUpdate {
    var stoppedWork: Bool {
        restart.map { $0.stopped + $0.ended + $0.actions > 0 } ?? false
    }

    /// Two updates with nobody there to read about the first: one note, from the
    /// release last read about, with all that stopped on the way.
    func joined(to unread: LandedUpdate?) -> LandedUpdate {
        guard let unread, unread.from != to else { return self }
        if unread.to == to { return unread }
        var note = self
        note.from = unread.from
        if let before = unread.restart {
            var total = restart ?? Outcome()
            total.stopped += before.stopped
            total.ended += before.ended
            total.actions += before.actions
            note.restart = total
        }
        return note
    }

    /// The release's own page, as the Mac's What's new opens.
    static func releasePage(_ release: String) -> URL? {
        URL(string: "https://github.com/gug007/lpm/releases/tag/v\(release)")
    }
}
