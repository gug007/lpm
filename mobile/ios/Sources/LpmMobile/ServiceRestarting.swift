import Foundation

/// A crashed service the Mac is about to start again: which try it is, out of how many.
struct ServiceRestarting: Equatable {
    let attempt: Int
    let of: Int

    init(_ o: [String: Any]) {
        attempt = o["try"] as? Int ?? 1
        of = o["of"] as? Int ?? 1
    }

    var text: String { "Starting again, try \(attempt) of \(of)" }
}
