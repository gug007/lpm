import SwiftUI

/// Round arrows on the preview's edges that step to the folder's previous and
/// next image, dimmed at the first and last, like the desktop viewer's.
struct ImageStepArrows: View {
    let steps: ImageSteps
    /// -1 for the previous image, 1 for the next.
    let onStep: (Int) -> Void

    var body: some View {
        HStack {
            arrow("chevron.left", label: "Previous image", delta: -1, enabled: steps.previous != nil)
            Spacer()
            arrow("chevron.right", label: "Next image", delta: 1, enabled: steps.next != nil)
        }
        .padding(.horizontal, 12)
    }

    private func arrow(_ symbol: String, label: String, delta: Int, enabled: Bool) -> some View {
        Button {
            onStep(delta)
        } label: {
            Image(systemName: symbol)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 40, height: 40)
                .background(Circle().fill(.black.opacity(0.55)))
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.25)
        .accessibilityLabel(label)
    }
}
