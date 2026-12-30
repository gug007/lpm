import Foundation

/// Every automation on the Mac paused at once, while each keeps its own switch.
extension AppModel {
    var canPauseAutomations: Bool {
        client?.hostFeatures.contains(LpmClient.pauseJobsFeature) == true
    }

    /// The pause every automation is under, if there is one.
    var automationsPause: AutomationsPause? {
        automations.lazy.compactMap(\.pauseNow).first
    }

    /// Something would start by itself, so there is something to pause.
    var automationsPausable: Bool {
        canPauseAutomations && automationsPause == nil
            && automations.contains { $0.valid && $0.enabled && $0.hasOnOffSwitch }
    }

    func pauseAutomations(until: Int?) {
        guard let client else { return }
        automationsPausing = true
        client.pauseJobs(until: until)
    }

    func resumeAutomations() {
        guard let client else { return }
        automationsPausing = true
        client.resumeJobs()
    }
}
