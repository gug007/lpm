import Foundation

/// What copy calls a paired machine, from the `platform` it reports: "Mac", "PC"
/// on Windows, "Linux host" on Linux. One that hasn't said (an older lpm, Demo
/// Mode) is a Mac. Before pairing nothing is known, so copy says "computer".
enum MachineNoun {
    static let unknown = "computer"

    static func of(_ platform: String?) -> String {
        switch platform {
        case "windows": return "PC"
        case "linux": return "Linux host"
        default: return "Mac"
        }
    }
}
