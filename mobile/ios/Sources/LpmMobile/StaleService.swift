import Foundation

/// A service that was saved while it ran and still runs with its old settings, as
/// the desktop's notice says it (serviceUpdateNotice.ts).
struct StaleService: Equatable {
    /// The name it runs under.
    let name: String
    /// Its new name, once renamed; empty otherwise.
    let renamed: String

    /// Nil when it doesn't run, or runs the same either way. `before` and `after`
    /// are its fields as the Mac writes them.
    init?(_ name: String, savedAs newName: String, before: [String: Any], after: [String: Any], in project: Project) {
        guard project.liveServiceNames.contains(name) else { return nil }
        // On a computer with a command of its own, a changed `cmd` changes nothing.
        let ownCmd = project.allServices.first { $0.name == name }?.runsSystemCmd ?? false
        guard Self.process(before, ownCmd) != Self.process(after, ownCmd) else { return nil }
        self.name = name
        renamed = newName == name ? "" : newName
    }

    /// Its process is still known by the old name, which only a new start ends.
    var canRestart: Bool { renamed.isEmpty }

    var message: String {
        let old = "\(name) still runs with its old settings."
        return canRestart ? old : "\(old) Stop and start the project to run \(renamed)."
    }

    private static func process(_ fields: [String: Any], _ ownCmd: Bool) -> NSDictionary {
        var process = fields.filter { ["cmd", "cwd", "port", "env"].contains($0.key) }
        if ownCmd { process["cmd"] = nil }
        return process as NSDictionary
    }
}
