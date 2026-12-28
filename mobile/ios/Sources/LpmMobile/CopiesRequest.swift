import Foundation

/// Copies asked for in the Duplicate sheet, kept until the Mac answers so that what was
/// typed for the ones it couldn't make isn't lost.
struct CopiesRequest: Identifiable {
    let id = UUID().uuidString
    let project: Project
    let options: DuplicateOptions
    /// Asked for by the composer's "Run in duplicates", whose own tab has the prompt by now.
    var runsHere = false

    /// The same request for its last `count` copies.
    func last(_ count: Int) -> CopiesRequest {
        var rest = options
        rest.count = count
        rest.labels = options.labels.suffix(count)
        rest.abouts = options.abouts.suffix(count)
        rest.prompts = options.prompts.suffix(count)
        return CopiesRequest(project: project, options: rest, runsHere: runsHere)
    }
}

/// What to do about copies that weren't made: the sheet again as it was when there are
/// none, else a request for the others.
enum CopiesLeft {
    case edit(CopiesRequest)
    case rest(CopiesRequest)

    /// Nil without a count from the Mac: one that doesn't say how many are left could
    /// have made a copy that would be made twice.
    init?(_ asked: CopiesRequest?, left: Int?) {
        guard let asked, let left, (1...max(1, asked.options.count)).contains(left) else { return nil }
        self = left == asked.options.count && !asked.runsHere ? .edit(asked) : .rest(asked.last(left))
    }

    var button: String {
        switch self {
        case .edit: return "Edit and try again"
        case .rest(let request):
            return request.options.count == 1 ? "Make the other one" : "Make the other \(request.options.count)"
        }
    }
}

/// Copies the Mac stopped making, for the alert that says so.
struct CopiesStopped: Identifiable {
    let id = UUID()
    let title: String
    let message: String
    let left: CopiesLeft
}

/// The Mac's answer to `duplicate`. `left` is how many of the copies asked for, from the
/// end, aren't there after an error; nil from a Mac that doesn't say.
struct DuplicateReply {
    let reqId: String?
    let error: String?
    let warning: String?
    let left: Int?

    init(_ o: [String: Any]) {
        let ok = o["ok"] as? Bool ?? false
        reqId = o["reqId"] as? String
        error = ok ? nil : (o["error"] as? String ?? "Couldn't duplicate the project.")
        warning = o["warning"] as? String
        left = o["left"] as? Int
    }
}
