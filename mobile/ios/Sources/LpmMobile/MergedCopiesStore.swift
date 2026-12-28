import Foundation

/// The live Mac's copies that have merged, reached as `model.mergedCopies`: asked
/// for while the projects list is on screen, and right after a merge from here.
@Observable @MainActor
final class MergedCopiesStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var copies: [MergedCopy] = []
    /// "Not now", by copy: the pull request it was said about.
    private(set) var dismissed: [String: Int] = [:]
    /// How many times the Mac has answered.
    private(set) var answers = 0
    @ObservationIgnored private var dismissedOn: UUID?
    @ObservationIgnored private var answeredAt = Date.distantPast

    /// As often as the desktop's sidebar looks.
    static let every: Duration = .seconds(5 * 60)
    private static let dismissedKey = "lpm.mergedCopies.dismissed."

    /// What the list offers to remove.
    var offered: [Project] {
        guard let model, model.link.isReady else { return [] }
        return MergedOffer.offered(model.projects, merged: copies, dismissed: dismissed)
    }

    /// Asks again at most once a minute, as the list comes and goes. `fresh`: a copy
    /// merged just now, looked up whatever the Mac last found.
    func ask(fresh: String? = nil) {
        guard fresh != nil || Date().timeIntervalSince(answeredAt) >= 55, let client = model?.client,
              client.hostFeatures.contains(LpmClient.mergedCopiesFeature) else { return }
        client.requestMergedCopies(fresh: fresh)
    }

    /// Asks at once about copies about to be removed. False when the Mac can't tell.
    func lookAgain(at names: [String]) -> Bool {
        guard let client = model?.client, client.hostFeatures.contains(LpmClient.mergedCopiesFeature) else {
            return false
        }
        // Merged ones are read again every time; only one of the others can be named.
        client.requestMergedCopies(fresh: names.first { name in !copies.contains { $0.project == name } } ?? names.first)
        return true
    }

    func apply(_ list: [MergedCopy]) {
        loadDismissed()
        answeredAt = Date()
        answers += 1
        copies = list
    }

    func dismiss(_ projects: [Project]) {
        for copy in copies where projects.contains(where: { $0.name == copy.project }) {
            dismissed[copy.project] = copy.number
        }
        dismissed = dismissed.filter { name, _ in copies.contains { $0.project == name } }
        if let id = model?.activeMacId {
            UserDefaults.standard.set(dismissed, forKey: Self.dismissedKey + id.uuidString)
        }
    }

    /// Removes copies, and no longer offers the merged ones among them.
    func remove(_ projects: [Project], keepsBranch: Bool) {
        let names = projects.map(\.name)
        model?.noteRemoving(projects)
        copies.removeAll { names.contains($0.project) }
        if names.count == 1 {
            model?.client?.removeProject(names[0], keepsBranch: keepsBranch)
        } else {
            model?.client?.removeProjects(names)
        }
    }

    static func forget(_ mac: UUID) {
        UserDefaults.standard.removeObject(forKey: dismissedKey + mac.uuidString)
    }

    private func loadDismissed() {
        guard let id = model?.activeMacId, id != dismissedOn else { return }
        dismissedOn = id
        dismissed = UserDefaults.standard.dictionary(forKey: Self.dismissedKey + id.uuidString) as? [String: Int] ?? [:]
    }
}

extension AppModel {
    func wireMergedCopies(_ c: LpmClient) {
        c.onMergedCopies = { [weak self, weak c] copies in
            guard let self, let c, c === self.client else { return }
            self.mergedCopies.apply(copies)
        }
    }
}
