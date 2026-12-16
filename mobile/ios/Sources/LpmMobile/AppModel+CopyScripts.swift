import Foundation

/// The scripts a project's copies run: the original's choice, set from Duplicate's
/// Advanced section and saved when a field is left, as on the desktop.
extension AppModel {
    var canSetCopyScripts: Bool {
        client?.hostFeatures.contains(LpmClient.copyScriptsFeature) == true
    }

    func loadCopyScripts(_ project: String) {
        guard canSetCopyScripts else { return }
        client?.requestCopyScripts(project: project)
    }

    /// Saves what was typed, if it's news to the Mac.
    func saveCopyScripts(_ project: Project, _ draft: CopyScriptsDraft) {
        guard canSetCopyScripts, let saved = copyScripts[project.name] else { return }
        let setup = (draft.setup ?? saved.setup.command).trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanup = (draft.cleanup ?? saved.cleanup.command).trimmingCharacters(in: .whitespacesAndNewlines)
        guard setup != saved.setup.command || cleanup != saved.cleanup.command else { return }
        copyScripts[project.name]?.setup.command = setup
        copyScripts[project.name]?.cleanup.command = cleanup
        client?.setCopyScripts(project: project.name, setup: setup, cleanup: cleanup)
    }

    func allowCopyScripts(_ project: Project) {
        guard let shown = copyScripts[project.name] else { return }
        Haptics.tap()
        client?.allowCopyScripts(project: project.name, setup: shown.setup.toAllow, cleanup: shown.cleanup.toAllow)
    }

    /// The script that runs before `project` is deleted, or "" when none will.
    func copyCleanup(_ project: Project) -> String {
        guard canSetCopyScripts, let cleanup = copyScripts[project.name]?.cleanup, !cleanup.held else { return "" }
        return cleanup.command
    }

    func wireCopyScripts(_ c: LpmClient) {
        c.onCopyScripts = { [weak self, weak c] project, scripts, error in
            guard let self, let c, c === self.client else { return }
            if let scripts {
                self.copyScripts[project] = scripts
            } else {
                // What's on the Mac isn't what was typed: read it again when asked.
                let wasSaving = self.copyScripts.removeValue(forKey: project) != nil
                if wasSaving, let error { self.actionError = error }
            }
        }
        c.onRemoveWarning = { [weak self] warning in self?.notice = warning }
    }
}
