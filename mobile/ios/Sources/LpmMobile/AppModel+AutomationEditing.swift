import Foundation

extension AppModel {
    /// Saves a new automation, which the list then offers to run.
    func createAutomation(id: String, job: [String: Any]) {
        automationCreating = AutomationCreated(id: id, name: job["label"] as? String ?? id)
        saveJob(id: id, source: "global", project: "", job: job)
    }

    /// Removes an automation from the list, with no editor open to tell of a failure.
    func removeAutomation(_ job: AutomationJob, copies: Bool) {
        automationRemoving = true
        deleteJob(id: job.id, source: job.source, project: job.project, deleteCopies: copies)
    }

    func failJobMutation(_ error: String) {
        automationCreating = nil
        if automationRemoving {
            automationRemoving = false
            automationError = error
        } else {
            jobMutationError = error
        }
    }
}
