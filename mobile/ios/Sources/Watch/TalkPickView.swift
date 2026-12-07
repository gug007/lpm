import SwiftUI

/// The projects (or agents) a plan can go to, the likeliest first; a tap
/// fills the plan and goes back to it.
struct TalkPickView: View {
    @Environment(\.dismiss) private var dismiss
    let pick: WatchPick
    let onPick: (WatchOption) -> Void

    var body: some View {
        List(pick.options) { option in
            Button(option.title) {
                onPick(option)
                dismiss()
            }
        }
        .navigationTitle(pick.title)
    }
}
