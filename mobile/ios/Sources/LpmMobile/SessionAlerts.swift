import SwiftUI

/// The alerts a session raises from any of its screens: a request the machine
/// refused, and a one-off notice. They come over whatever is open, as `.alert` up here
/// would close a sheet with what was typed in it.
struct SessionAlerts: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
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
    }

    /// After the update that raised it, so a sheet that one closes is seen to be going.
    private func show(_ title: String, _ message: String) {
        DispatchQueue.main.async { TopAlert.show(title, message) }
    }
}
