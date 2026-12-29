import SwiftUI

/// Holds every automation for a while, each choice saying until when.
struct AutomationPauseMenu: View {
    let onPause: (Int?) -> Void

    var body: some View {
        Menu {
            Section("Pause all automations") {
                ForEach(AutomationPauseChoice.all(), id: \.label) { choice in
                    Button {
                        Haptics.tap()
                        onPause(choice.until)
                    } label: {
                        Text(choice.label)
                        Text(choice.note)
                    }
                }
            }
        } label: {
            Image(systemName: "pause")
        }
        .accessibilityLabel("Pause all")
    }
}
