import Foundation

extension Project {
    /// With no profile of this name declared, it starts every service.
    static let everyService = "default"

    /// The profile Start runs: the one in use, else the last one used. Empty leaves
    /// the choice to the Mac.
    var startProfile: String { activeProfile.isEmpty ? lastProfile : activeProfile }

    /// The declared profile Start runs; nil when it starts every service.
    var runProfile: String? {
        let name = startProfile.isEmpty ? Self.everyService : startProfile
        return profiles.contains { $0.name == name } ? name : nil
    }

    /// The name Start carries while the project is stopped: the last profile used,
    /// while it's a declared one.
    var startLabelProfile: String? {
        !running && profiles.contains { $0.name == lastProfile } ? lastProfile : nil
    }

    /// Whether every service is a choice beside the profiles: with a `default` of
    /// its own, that is what a project starts instead.
    var offersEveryService: Bool {
        !profiles.isEmpty && !profiles.contains { $0.name == Self.everyService }
    }
}
