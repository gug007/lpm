import Foundation

/// A commit being written: its message, the files left out of it, those with only
/// some changes in it, and the message the Mac last drafted.
struct CommitDraft: Equatable {
    var message = ""
    private(set) var deselected: Set<String> = []
    private(set) var picks: [String: CommitPick] = [:]
    private(set) var drafted: String?
    /// The message the Mac's took the place of, to put it back.
    private var typed: String?
    /// Files that changed under their ticks, so that one had no change to go to.
    private var moved: Set<String> = []

    var isEmpty: Bool {
        message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && deselected.isEmpty
            && !picks.values.contains(where: \.leavesSome)
    }

    /// The message the Mac wrote goes in the box. One it wrote before, left as it was,
    /// isn't worth keeping: the typed one before it still is.
    mutating func take(_ written: String) {
        if message != drafted { typed = message }
        message = written
        drafted = written
    }

    /// The typed message the Mac's replaced; nil once that one is edited.
    var replaced: String? {
        guard let typed, message == drafted, typed != message,
              !typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return typed
    }

    mutating func putBack() {
        if let replaced { message = replaced }
    }

    func includes(_ path: String) -> Bool { !deselected.contains(path) }
    /// The file is in the commit without some of its changes.
    func inPart(_ path: String) -> Bool { picks[path]?.leavesSome ?? false }

    /// The whole file in or out, whatever was ticked in it.
    mutating func include(_ path: String, _ included: Bool) {
        picks[path] = nil
        moved.remove(path)
        if included { deselected.remove(path) } else { deselected.insert(path) }
    }

    /// A tap on the file's checkmark: one with changes left out takes them all.
    mutating func toggle(_ path: String) { include(path, inPart(path) || !includes(path)) }

    /// With no tick left, the file is out.
    mutating func pick(_ pick: CommitPick) {
        include(pick.path, !pick.ticked.isEmpty)
        if !pick.ticked.isEmpty { picks[pick.path] = pick }
    }

    /// The changes of the file, as it was read, that go in.
    func ticked(_ path: String, in file: CommitFileChanges) -> Set<Int> {
        picks[path]?.carried(to: file, by: .text).pick.ticked ?? (includes(path) ? Set(file.changes.indices) : [])
    }

    mutating func toggleChange(_ path: String, _ file: CommitFileChanges, _ index: Int) {
        let next = ticked(path, in: file).symmetricDifference([index])
        pick(CommitPick(path: path, stamp: file.stamp, ticked: next, changes: file.changes))
    }

    /// The picked file was read again (nil when it only goes in whole now): its ticks
    /// go to the same changes.
    mutating func follow(_ path: String, _ file: CommitFileChanges?, by carry: CommitPick.Carry) {
        guard let picked = picks[path], file?.stamp != picked.stamp else { return }
        let next = file.map { picked.carried(to: $0, by: carry) }
        if let next { pick(next.pick) } else { include(path, false) }
        if next?.lost ?? true { moved.insert(path) }
    }

    /// The file's ticks were on screen, whatever it went through.
    mutating func looked(at path: String) { moved.remove(path) }

    /// "billing.ts changed. Check which of its changes are ticked."
    func movedNotice(_ files: [GitFile]) -> String? {
        let paths = files.map(\.path).filter(moved.contains)
        guard !paths.isEmpty else { return nil }
        return "\(joinedWords(paths)) changed. Check which of \(paths.count > 1 ? "their" : "its") changes are ticked."
    }

    /// What goes in of the project's changed files: these whole, and the ticked
    /// changes of those.
    func contents(_ files: [GitFile]) -> (files: [String], picks: [CommitPick]) {
        let paths = files.map(\.path).filter(includes)
        return (paths.filter { picks[$0] == nil }, paths.compactMap { picks[$0] })
    }
}
