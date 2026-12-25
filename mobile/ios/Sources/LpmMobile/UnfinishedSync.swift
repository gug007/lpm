import Foundation

/// A synced copy whose first sync isn't through, so files are missing
/// (PROTOCOL.md, `unfinishedSync`), in the words of the desktop's bar above it.
struct UnfinishedSync: Equatable {
    enum State: String { case arriving, waiting, stopped }

    /// The computer it is copied from.
    let from: String
    let state: State
    /// Why a stopped one stopped, as a sentence.
    let why: String

    init?(_ o: [String: Any]?) {
        guard let o, let from = o["from"] as? String, !from.isEmpty else { return nil }
        self.from = from
        state = (o["state"] as? String).flatMap(State.init) ?? .arriving
        why = o["why"] as? String ?? ""
    }

    /// Beside its name in the projects list.
    var mark: String {
        switch state {
        case .arriving: return "Still arriving from \(from)"
        case .waiting: return "Waiting for \(from)"
        case .stopped: return "Not finished"
        }
    }

    /// It won't go on by itself just now.
    var isHeldUp: Bool { state != .arriving }

    /// What the project's screen says about it: the first words, then the rest.
    var lead: String {
        switch state {
        case .arriving: return "Still arriving from \(from)."
        case .waiting: return "Waiting for \(from)."
        case .stopped: return "Not finished, so files are missing."
        }
    }

    var rest: String {
        switch state {
        case .arriving: return "Not all files are here yet."
        case .waiting: return "The rest of the project comes once it's connected."
        case .stopped: return why
        }
    }

    var symbol: String { state == .stopped ? "pause.circle" : "arrow.triangle.2.circlepath" }
}
