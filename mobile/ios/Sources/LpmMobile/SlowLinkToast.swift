import SwiftUI

/// What a slow link means for typing: said once per slow spell over the
/// terminal's composer, and under the connection details while it lasts.
enum SlowLink {
    static let hint = "Typing in the terminal may lag. The message field sends whole lines."

    static func toast(ms: Int) -> String { "Slow link, \(ms) ms. \(hint)" }
}

/// Raises the slow-link toast when the link turns slow under an open terminal,
/// or when a terminal opens on a link that already is. A toast already up
/// (an Undo, say) keeps its place.
struct SlowLinkToast: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var toast: ComposerToast?

    func body(content: Content) -> some View {
        content.onChange(of: model.link.latency.isSlow, initial: true) { _, slow in
            let link = model.link
            guard slow, link.isReady, !link.slowHintShown, toast == nil, let ms = link.latency.ms else { return }
            link.slowHintShown = true
            toast = ComposerToast(text: SlowLink.toast(ms: ms))
        }
    }
}
