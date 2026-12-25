import SwiftUI

/// The alerts a session raises from any of its screens: a request the machine
/// refused, a one-off notice, and copies it couldn't make, with a way to make them.
/// They come over whatever is open, as `.alert` up here would close a sheet with what
/// was typed in it.
struct SessionAlerts: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        @Bindable var model = model
        content
            .onChange(of: model.actionError) { _, error in
                guard let error else { return }
                model.actionError = nil
                show("Couldn't complete that", error)
            }
            .onChange(of: model.notice) { _, notice in
                guard let notice else { return }
                model.notice = nil
                show("Heads up", notice)
            }
            .onChange(of: model.copiesStopped?.id) { _, _ in
                guard let stopped = model.copiesStopped else { return }
                model.copiesStopped = nil
                DispatchQueue.main.async {
                    TopAlert.ask(stopped.title, stopped.message, confirm: stopped.left.button, cancel: "OK") {
                        model.resume(stopped.left)
                    }
                }
            }
            .sheet(item: $model.copiesAgain) { request in
                let project = model.projects.first { $0.name == request.project.name } ?? request.project
                DuplicateOptionsView(project: project, defaults: model.duplicateDefaults, again: request.options) {
                    model.duplicateProject(project, options: $0)
                }
                .environment(model)
            }
    }

    /// After the update that raised it, so a sheet that one closes is seen to be going.
    private func show(_ title: String, _ message: String) {
        DispatchQueue.main.async { TopAlert.show(title, message) }
    }
}
