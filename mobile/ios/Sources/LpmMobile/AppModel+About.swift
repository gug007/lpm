import Foundation

/// A project's About: a few lines on what it's for, with the links to its
/// ticket or thread, set in Duplicate or from the project's menu.
extension AppModel {
    var canEditAbout: Bool {
        client?.hostFeatures.contains(LpmClient.projectAboutFeature) == true
    }

    /// The row wears the new About at once; the projects push replaces it with
    /// what the Mac wrote, and a refusal re-asks for the list.
    func setProjectAbout(_ p: Project, about: String) {
        let trimmed = about.trimmingCharacters(in: .whitespacesAndNewlines)
        guard canEditAbout, trimmed != p.about else { return }
        if let idx = projects.firstIndex(where: { $0.name == p.name }) {
            projects[idx] = projects[idx].withAbout(trimmed)
        }
        Haptics.tap()
        client?.setProjectAbout(project: p.name, about: trimmed)
    }

    func wireAbout(_ c: LpmClient) {
        c.onSetProjectAbout = { [weak self, weak c] _, error in
            guard let self, let c, c === self.client, let error else { return }
            self.actionError = error
            c.requestProjects()
        }
        c.onLinkIcon = { [weak self, weak c] url, icon in
            guard let self, let c, c === self.client else { return }
            self.linkIcons.apply(url: url, icon: icon)
        }
    }
}
