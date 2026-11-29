import Foundation

/// Actions waiting to run after something else, reached as `model.runAfter`:
/// the waits the Mac holds, what an action can wait for, and arming or ending a
/// wait. The Mac watches for each event and runs the action itself.
@Observable @MainActor
final class RunAfterStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    var waits: [String: RunAfterWait] = [:]
    /// What each action can wait for, by `RunAfterWait.key`; nil while it's asked.
    var options: [String: [RunAfterOption]] = [:]
    var optionErrors: [String: String] = [:]
    var errors: [String: String] = [:]
    @ObservationIgnored private var arming: [String: String] = [:]

    var available: Bool { client?.hostFeatures.contains(LpmClient.runAfterFeature) == true }

    func canWait(_ action: Action) -> Bool { available && action.canRunAfter }

    func wait(project: String, action: String) -> RunAfterWait? {
        waits[RunAfterWait.key(project, action)]
    }

    func noteReady(features: Set<String>) {
        guard features.contains(LpmClient.runAfterFeature) else {
            waits = [:]
            return
        }
        client?.requestRunAfterList()
    }

    func apply(_ list: [RunAfterWait]) {
        waits = Dictionary(list.map { ($0.key, $0) }, uniquingKeysWith: { $1 })
    }

    func loadOptions(project: String, action: String) {
        let key = RunAfterWait.key(project, action)
        options[key] = nil
        optionErrors[key] = nil
        client?.requestRunAfterOptions(project: project, action: action)
    }

    func applyOptions(project: String, action: String, options list: [RunAfterOption], error: String?) {
        let key = RunAfterWait.key(project, action)
        optionErrors[key] = error
        options[key] = list.map { named($0, project: project) }
    }

    func arm(project: String, action: Action, option: RunAfterOption, inputValues: [String: String]) {
        errors[RunAfterWait.key(project, action.name)] = nil
        arming[project] = action.name
        client?.runAfterArm(RunAfterWait(project: project, action: action, option: option, inputValues: inputValues))
    }

    func applyArm(project: String, error: String?) {
        guard let action = arming.removeValue(forKey: project) else { return }
        if let error {
            errors[RunAfterWait.key(project, action)] = error
            Haptics.error()
        } else {
            Haptics.success()
        }
    }

    func cancel(project: String, action: String) {
        waits[RunAfterWait.key(project, action)] = nil
        client?.runAfterCancel(project: project, action: action)
    }

    func handleConnectionReset() {
        waits = [:]
        options = [:]
        optionErrors = [:]
        arming = [:]
    }

    private func named(_ option: RunAfterOption, project: String) -> RunAfterOption {
        guard option.on == "actionFinished", !option.action.isEmpty,
              let running = model?.projects.first(where: { $0.name == project })?.actions
                  .flatMap(\.runnableLeaves).first(where: { $0.name == option.action })
        else { return option }
        return option.named(running.shortName)
    }
}

extension AppModel {
    func wireRunAfter(_ c: LpmClient) {
        c.onRunAfter = { [weak self, weak c] waits in
            guard let self, let c, c === self.client else { return }
            self.runAfter.apply(waits)
        }
        c.onRunAfterOptions = { [weak self, weak c] project, action, options, error in
            guard let self, let c, c === self.client else { return }
            self.runAfter.applyOptions(project: project, action: action, options: options, error: error)
        }
        c.onRunAfterArm = { [weak self, weak c] project, error in
            guard let self, let c, c === self.client else { return }
            self.runAfter.applyArm(project: project, error: error)
        }
    }
}
