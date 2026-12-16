import Foundation

/// One of the two scripts a project runs for its copies (the desktop's copyScripts.ts).
struct CopyScript: Equatable {
    /// What runs; empty for nothing.
    var command = ""
    /// The one in the repo's .lpm.yml, or empty.
    var repo = ""
    /// The repo's, not allowed yet, so it doesn't run.
    var held = false

    /// What Allow is about. Empty once something else was typed over the repo's.
    var toAllow: String { held && command == repo ? repo : "" }
}

struct CopyScripts: Equatable {
    var setup = CopyScript()
    var cleanup = CopyScript()

    var held: Bool { setup.held || cleanup.held }

    /// The recap beside the closed Advanced section.
    var summary: String {
        if held { return "The repo's scripts need your OK" }
        switch (setup.command.isEmpty, cleanup.command.isEmpty) {
        case (true, true): return "No scripts"
        case (false, false): return "Setup and cleanup scripts"
        case (false, true): return "Setup script"
        case (true, false): return "Cleanup script"
        }
    }
}

extension CopyScripts {
    init(_ raw: Any?) {
        let o = raw as? [String: Any]
        self.init(setup: CopyScript(o?["setup"]), cleanup: CopyScript(o?["cleanup"]))
    }
}

private extension CopyScript {
    init(_ raw: Any?) {
        let o = raw as? [String: Any]
        self.init(command: o?["command"] as? String ?? "", repo: o?["repo"] as? String ?? "",
                  held: o?["held"] as? Bool ?? false)
    }
}

/// The scripts as the Duplicate sheet's fields hold them; nil until they're read.
struct CopyScriptsDraft: Equatable {
    var setup: String?
    var cleanup: String?
}
