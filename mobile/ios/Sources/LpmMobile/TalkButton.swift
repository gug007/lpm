import SwiftUI

extension AppModel {
    /// The live Mac can turn a request into a plan. A Mac that's away can't, but
    /// its sheet stays up through a dropped link.
    var talkOffered: Bool {
        guard talk.available, !projects.isEmpty else { return false }
        return talk.open || link.isReady || link.quietReconnect
    }
}

/// The button at the leading end of the projects list's top bar that takes one
/// spoken or typed request.
struct TalkButton: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Button {
            Haptics.tap()
            model.talk.begin()
        } label: {
            Image(systemName: "waveform")
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(Color.accentColor)
        }
        .accessibilityLabel("Talk")
    }
}

/// The Talk sheet, presented above the tabs rather than by the toolbar button so a
/// rebuilt bar doesn't take it down.
struct TalkSheetPresenter: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content.sheet(isPresented: Binding(
            get: { model.talkOffered && model.talk.open },
            set: { model.talk.open = $0 }
        )) { TalkSheet() }
    }
}
