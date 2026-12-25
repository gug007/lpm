import Foundation

/// What deleting a service does, as the desktop's question says it: a running one
/// is stopped first, and the profiles that list it go on without it.
struct ServiceRemoval: Identifiable, Equatable {
    let service: String
    let running: Bool
    let shortened: [String]
    let emptied: [String]
    var id: String { service }

    /// `macStops`: an older Mac only edits the config, and leaves it running.
    init(_ service: String, in project: Project, macStops: Bool) {
        self.service = service
        running = macStops && project.liveServiceNames.contains(service)
        let listing = project.profiles.filter { $0.services.contains(service) }
        let left = listing.filter { $0.services.contains { $0 != service } }.map(\.name)
        shortened = left
        emptied = listing.map(\.name).filter { !left.contains($0) }
    }

    var title: String { running ? "Stop and delete \(service)?" : "Delete \(service)?" }
    var button: String { running ? "Stop and Delete" : "Delete" }

    var message: String {
        var parts = [running
            ? "\(service) is running. This stops it and removes it from this project's config."
            : "Remove it from this project's config."]
        if !shortened.isEmpty { parts.append("\(Self.profiles(shortened)) will start without it.") }
        if !emptied.isEmpty { parts.append("\(Self.profiles(emptied)) will have no services left.") }
        return parts.joined(separator: " ")
    }

    private static func profiles(_ names: [String]) -> String {
        "The \(joinedWords(names)) \(names.count == 1 ? "profile" : "profiles")"
    }
}
