import Foundation

/// What a new branch starts from, said under its name, and what comes along onto it.
func newBranchNote(from branch: String, uncommitted: Int) -> String {
    let start = "Starts from \(branch.isEmpty ? "what’s checked out" : branch) and switches to it."
    switch uncommitted {
    case ..<1: return start
    case 1: return "\(start) Your uncommitted file comes along."
    default: return "\(start) Your \(uncommitted) uncommitted files come along."
    }
}
