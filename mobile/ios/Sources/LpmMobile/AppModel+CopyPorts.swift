import Foundation

/// Give each copy its own ports: the original's choice, set from Duplicate's
/// Options the moment it's flipped, as on the desktop.
extension AppModel {
    var canSetCopyPorts: Bool {
        client?.hostFeatures.contains(LpmClient.copyPortsFeature) == true
    }

    /// The original and every copy of it wear the choice at once; the projects
    /// push replaces it with what the Mac wrote, and a refusal re-asks for the list.
    func setCopyPorts(_ project: Project, on: Bool) {
        let p = projects.first { $0.name == project.name } ?? project
        guard canSetCopyPorts, on != (p.copyPorts != nil) else { return }
        let original = p.isDuplicate ? p.parentName : p.name
        let step = on ? CopyPorts.step : nil
        for i in projects.indices where projects[i].name == original || projects[i].parentName == original {
            projects[i] = projects[i].withCopyPorts(step)
        }
        Haptics.tap()
        client?.setCopyPorts(project: p.name, step: step)
    }

    func wireCopyPorts(_ c: LpmClient) {
        c.onSetCopyPorts = { [weak self, weak c] _, error in
            guard let self, let c, c === self.client, let error else { return }
            self.actionError = error
            c.requestProjects()
        }
    }
}
