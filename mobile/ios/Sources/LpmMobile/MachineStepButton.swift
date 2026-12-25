import SwiftUI

/// The one thing that may bring a computer in the projects list back.
struct MachineStepButton: View {
    @Environment(AppModel.self) private var model
    let step: MachineTrouble.Step
    let section: MachineSection

    var body: some View {
        Button(step.buttonLabel) {
            Haptics.tap()
            model.take(step, on: section)
        }
        .buttonStyle(.borderless)
        .font(.subheadline.weight(.semibold))
        .textCase(nil)
        .disabled(!model.canTake(step, on: section))
        .accessibilityLabel("\(step.buttonLabel) \(section.machine.name)")
    }
}

private extension MachineTrouble.Step {
    var buttonLabel: String {
        switch self {
        case .wake: return "Wake"
        case .reconnect: return "Reconnect"
        case .pairAgain: return "Pair again"
        case .settings: return "Connection settings"
        }
    }
}
