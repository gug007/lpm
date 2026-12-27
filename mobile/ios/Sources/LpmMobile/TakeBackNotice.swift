import SwiftUI

/// Says over a tab's composer why a message stayed in Claude's queue.
struct TakeBackNotice: ViewModifier {
    @Environment(AppModel.self) private var model
    let terminal: String
    @Binding var toast: ComposerToast?

    func body(content: Content) -> some View {
        content.onChange(of: model.takeBacks.stayed) { _, stayed in
            guard let stayed, stayed.terminal == terminal else { return }
            Haptics.warning()
            toast = ComposerToast(text: stayed.title, detail: stayed.detail)
        }
    }
}
