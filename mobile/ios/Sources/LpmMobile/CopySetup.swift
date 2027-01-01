import Foundation

/// What gets a new copy ready on the Mac: the install or the setup script that runs
/// in it, which its services wait for.
struct CopySetup: Equatable {
    let command: String
    /// Milliseconds since 1970.
    let startedAt: Int

    init?(_ o: [String: Any]?) {
        guard let o, let command = o["command"] as? String else { return nil }
        self.command = command
        startedAt = o["startedAt"] as? Int ?? 0
    }
}

extension Project {
    /// Its services wait: half a copy's packages may be missing, or its whole folder.
    /// Ones it already runs can be stopped.
    var startWaits: Bool { (setup != nil || folderGone != nil) && !running }
}
