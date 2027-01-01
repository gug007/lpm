import SwiftUI

/// An action, a service or a profile deleted here: out of sight at once, though the
/// Mac hears only once its undo passes.
struct ConfigDelete {
    enum Kind { case service, profile, action }

    let kind: Kind
    /// The project as it was, to put the entry back from.
    let project: Project
    let key: String
    let label: String

    var message: String { "\(label) deleted" }

    func hidden(from projects: [Project]) -> [Project] {
        projects.map { $0.name == project.name ? $0.without(kind, key) : $0 }
    }
}

extension AppModel {
    /// Deletes it: it leaves the lists at once but reaches the Mac only once the undo
    /// window passes, so Undo has nothing to put back there.
    func deleteFromConfig(_ kind: ConfigDelete.Kind, _ key: String, label: String? = nil, in project: Project) {
        finishConfigDelete()
        let original = projects.first { $0.name == project.name } ?? project
        let delete = ConfigDelete(kind: kind, project: original, key: key, label: label ?? key)
        heldConfigDelete = delete
        projects = delete.hidden(from: projects)
        configDeleteWindow.restart { [weak self] in self?.finishConfigDelete() }
    }

    func undoConfigDelete() {
        guard let held = takeConfigDelete() else { return }
        projects = projects.map { $0.name == held.project.name ? $0.withConfig(of: held.project) : $0 }
        client?.requestProjects()
    }

    /// Sends the delete still waiting on its undo now.
    func finishConfigDelete() {
        guard let held = takeConfigDelete() else { return }
        switch held.kind {
        case .service: deleteService(project: held.project.name, key: held.key)
        case .profile: deleteProfile(project: held.project.name, name: held.key)
        case .action: deleteAction(project: held.project.name, key: held.key)
        }
    }

    func deleteService(project: String, key: String) {
        sendConfigDelete { $0.deleteService(project: project, key: key) }
    }

    func deleteProfile(project: String, name: String) {
        sendConfigDelete { $0.deleteProfile(project: project, name: name) }
    }

    func deleteAction(project: String, key: String) {
        sendConfigDelete { $0.deleteAction(project: project, key: key) }
    }

    /// Without an error of its own: one sent while the link is down goes out once
    /// it's back.
    private func sendConfigDelete(_ send: (LpmClient) -> Void) {
        guard let client else { return }
        configDeletesInFlight += 1
        configTimeout.arm("delete", seconds: 20) { [weak self] in
            self?.configDeletesInFlight = 0
            self?.waitingOnConfigDelete = []
        }
        send(client)
    }

    /// Runs `send` once the Mac has answered the deletes made here. Sent beside one,
    /// a save could be written over, and a file read could still have the entry.
    func afterConfigDelete(_ send: @escaping (LpmClient) -> Void) {
        finishConfigDelete()
        if configDeletesInFlight > 0 {
            waitingOnConfigDelete.append(send)
        } else if let client {
            send(client)
        }
    }

    /// An editor waits on its own save, so a delete never closes one.
    func finishConfigDeletion(_ error: String?, _ c: LpmClient) {
        configDeletesInFlight = max(0, configDeletesInFlight - 1)
        if let error { actionError = error }
        if configDeletesInFlight == 0 {
            configTimeout.cancel("delete")
            let waiting = waitingOnConfigDelete
            waitingOnConfigDelete = []
            waiting.forEach { $0(c) }
        }
        c.requestProjects()
        c.requestSidebar()
    }

    private func takeConfigDelete() -> ConfigDelete? {
        configDeleteWindow.cancel()
        defer { heldConfigDelete = nil }
        return heldConfigDelete
    }
}

extension View {
    /// Undo for an action, a service or a profile just deleted, at the bottom of
    /// the screen.
    func configUndoBar(_ model: AppModel) -> some View {
        safeAreaInset(edge: .bottom) {
            UndoBar(message: model.heldConfigDelete?.message, id: model.heldConfigDelete?.key) {
                model.undoConfigDelete()
            }
        }
    }
}
