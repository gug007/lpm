import SwiftUI

/// "Stop Agent Sign-ins…" in the Mac menu, for when something looks wrong: the
/// Mac closes every agent browser, signs every project out of all sites and puts
/// every Always login back on Ask. It asks first.
struct SignInStopMenuItem: View {
    @Environment(AppModel.self) private var model
    @Binding var confirm: Bool

    var body: some View {
        if model.signin.canStop {
            Button(role: .destructive) { confirm = true } label: {
                Label("Stop Agent Sign-ins…", systemImage: "hand.raised")
            }
            .disabled(model.signin.stopping)
        }
    }
}

extension View {
    /// Asks before Stop Agent Sign-ins signs every project out.
    func confirmsSignInStop(_ isPresented: Binding<Bool>, macName: String, model: AppModel) -> some View {
        confirmationDialog("Stop agent sign-ins on \(macName)?", isPresented: isPresented, titleVisibility: .visible) {
            Button("Stop and Sign Out Everywhere", role: .destructive) { model.signin.stopEverything() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Closes every agent browser, signs every project out of all sites and puts every “Always” login back on “Ask me each time”. Saved logins stay.")
        }
    }
}
