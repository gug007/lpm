import Foundation

/// What a video can be about without a typed prompt: Send asks for the first
/// with an empty field while video is on, and its menu lists them all. Kept in
/// step with the desktop's `videoSubjects.ts` and Android's `VideoSubject`.
enum VideoSubject: String, CaseIterable, Identifiable {
    case recap, changes, commit, project, demo

    var id: String { rawValue }

    static let defaultSubject = VideoSubject.recap

    /// Send's face while an empty field asks for the default subject.
    static let sendLabel = "Recap as video"

    var label: String {
        switch self {
        case .recap: "What you just did"
        case .changes: "My changes"
        case .commit: "Last commit"
        case .project: "This project"
        case .demo: "Demo the app"
        }
    }

    var symbol: String {
        switch self {
        case .recap: "arrow.counterclockwise"
        case .changes: "checklist"
        case .commit: "clock"
        case .project: "map"
        case .demo: "play.rectangle.fill"
        }
    }

    func description(changed: Int) -> String {
        switch self {
        case .recap: "A recap of this session"
        case .changes: "\(changed) uncommitted \(changed == 1 ? "file" : "files")"
        case .commit: "What it changed and why"
        case .project: "A tour of what it does and how it's built"
        case .demo: "Shows the running app in use"
        }
    }

    var prompt: String {
        switch self {
        case .recap: "Recap what you did in this session: what changed, why, and how to try it --for me"
        case .changes: "Walk me through my uncommitted changes --for me"
        case .commit: "Explain the last commit: what it changed and why --for me"
        case .project: "Give a tour of this project: what it does and how it is put together"
        case .demo: "Demo the running app: open it at its local address and show its main flows"
        }
    }

    /// The subjects that apply to the project right now, in menu order.
    static func available(gitRepo: Bool, changed: Int, appRunning: Bool) -> [VideoSubject] {
        allCases.filter {
            switch $0 {
            case .recap, .project: true
            case .changes: gitRepo && changed > 0
            case .commit: gitRepo
            case .demo: appRunning
            }
        }
    }
}
