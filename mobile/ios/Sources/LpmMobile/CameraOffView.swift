import SwiftUI

/// The scanner without camera access: what happened, the way to Settings, and the
/// typed code for pairing without the camera.
struct CameraOffView: View {
    let onOpenSettings: () -> Void
    let onEnterCode: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Camera access is off", systemImage: "video.slash")
        } description: {
            Text("Turn it on in Settings to scan the code, or type the code that your computer shows.")
        } actions: {
            VStack(spacing: 12) {
                Button(action: onOpenSettings) { label("Open Settings") }
                    .buttonStyle(.borderedProminent)
                Button(action: onEnterCode) { label("Enter the Code Instead") }
                    .buttonStyle(.bordered)
            }
            .buttonBorderShape(.capsule)
            .controlSize(.large)
            .frame(maxWidth: 320)
            .padding(.top, 8)
        }
    }

    private func label(_ text: String) -> some View {
        Text(text).font(.headline).frame(maxWidth: .infinity)
    }
}
