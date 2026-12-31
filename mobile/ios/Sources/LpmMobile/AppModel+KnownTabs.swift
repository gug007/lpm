import Foundation

extension AppModel {
    /// Runs `start`, which opens a new tab in `project`, once the project's open tabs are
    /// known: the new one is told from them. A screen outside the project hasn't asked.
    func withKnownTabs(_ project: String, _ start: @escaping () -> Void) {
        guard terminals[project] == nil, demoMode || link.isReady else { return start() }
        creatingTerminals.insert(project)
        tabWaits[project] = start
        loadTerminals(project)
        creatingTimeout.arm(project, seconds: 8) { [weak self] in self?.tabsArrived(project) }
    }

    func tabsArrived(_ project: String) {
        guard let start = tabWaits.removeValue(forKey: project) else { return }
        creatingTimeout.cancel(project)
        creatingTerminals.remove(project)
        start()
    }
}
