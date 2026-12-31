import Foundation
import Observation

/// Why the Mac refused to start a service, until it runs or the next try. The Mac
/// answers a toggle by project and service; one that predates those names answers in
/// the order it was asked, more or less, so the oldest toggle still out is taken.
@Observable final class StartRefusals {
    struct Toggle: Equatable {
        let project: String
        let service: String
        let desired: Bool
    }

    /// project -> service -> the Mac's reason.
    private(set) var reasons: [String: [String: String]] = [:]
    @ObservationIgnored private var toggles: [Toggle] = []
    @ObservationIgnored private var starts: [String] = []
    /// Services asked to restart: `true` for one that was running, which the lists go on
    /// calling running until its new process is up.
    @ObservationIgnored private var restarts: [Restart: Bool] = [:]

    struct Restart: Hashable {
        let project: String
        let service: String
    }

    func reason(_ project: String, _ service: String) -> String? { reasons[project]?[service] }

    func toggling(_ project: String, _ service: String, desired: Bool) {
        toggles.removeAll { $0.project == project && $0.service == service }
        toggles.append(Toggle(project: project, service: service, desired: desired))
        trying(project, service)
    }

    /// The whole project was asked to start, so nothing said of its services holds.
    func starting(_ project: String) {
        starts.removeAll { $0 == project }
        starts.append(project)
        reasons[project] = nil
    }

    func trying(_ project: String, _ service: String) {
        guard reasons[project]?[service] != nil else { return }
        reasons[project]?[service] = nil
    }

    func toggleAnswered(project: String?, service: String?, error: String?) -> Toggle? {
        let at = project == nil ? toggles.indices.first
            : toggles.firstIndex { $0.project == project && $0.service == service }
        guard let at else { return nil }
        let toggle = toggles.remove(at: at)
        if toggle.desired, let error { reasons[toggle.project, default: [:]][toggle.service] = error }
        return toggle
    }

    func restarting(_ project: String, _ service: String, running: Bool) {
        restarts[Restart(project: project, service: service)] = running
        trying(project, service)
    }

    func isRestarting(_ project: String, _ service: String) -> Bool {
        restarts[Restart(project: project, service: service)] == true
    }

    func restartSettled(_ project: String, _ service: String) {
        restarts[Restart(project: project, service: service)] = nil
    }

    /// The restarts an answer is for: a Mac that names none may mean any that are out.
    func restartAnswered(project: String?, service: String?) -> [Restart] {
        guard let project, let service else {
            defer { restarts = [:] }
            return Array(restarts.keys)
        }
        restartSettled(project, service)
        return [Restart(project: project, service: service)]
    }

    /// Why a service that ended didn't come back, kept under it.
    func refused(_ project: String, _ service: String, _ error: String) {
        reasons[project, default: [:]][service] = error
    }

    func startAnswered(project: String?) -> String? {
        guard let at = project == nil ? starts.indices.first : starts.firstIndex(where: { $0 == project })
        else { return nil }
        return starts.remove(at: at)
    }

    func projectsChanged(_ projects: [Project]) {
        guard !reasons.isEmpty else { return }
        for p in projects {
            for service in p.liveServiceNames { trying(p.name, service) }
        }
    }

    /// The socket dropped: no answer is coming for what was asked on it.
    func linkLost() {
        toggles = []
        starts = []
        restarts = [:]
    }

    func reset() {
        linkLost()
        reasons = [:]
    }
}

extension AppModel {
    /// The Mac's answer to a tap on a service. Its reason stays under the service,
    /// and a refused stop has no place there, so it's told like a refused Stop.
    func serviceToggled(project: String?, service: String?, error: String?) {
        guard let toggle = startRefusals.toggleAnswered(project: project, service: service, error: error) else {
            if let error, project == nil { actionError = error }
            return
        }
        guard let error else { return }
        if pendingServiceToggle[toggle.project]?[toggle.service] == toggle.desired {
            pendingServiceToggle[toggle.project]?[toggle.service] = nil
        }
        if !toggle.desired { actionError = error }
    }

    /// A restart is over with its answer. One the Mac refused is told under a service
    /// that isn't running, and like any other failure while the old one still is.
    func serviceRestarted(project: String?, service: String?, error: String?) {
        for asked in startRefusals.restartAnswered(project: project, service: service) {
            let live = projects.first { $0.name == asked.project }?.liveServiceNames.contains(asked.service) ?? false
            if error != nil || live { pendingServiceToggle[asked.project]?[asked.service] = nil }
            if let error, !live, project != nil {
                startRefusals.refused(asked.project, asked.service, error)
                return
            }
        }
        if let error { actionError = error }
    }

    func projectStarted(project: String?, error: String?) {
        let asked = startRefusals.startAnswered(project: project)
        guard let error else { return }
        if let asked, pendingRun[asked] == true { pendingRun[asked] = nil }
        actionError = error
    }
}
