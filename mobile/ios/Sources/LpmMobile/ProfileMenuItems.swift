import SwiftUI

/// The profiles a project can start with, the running one ticked and, while it's
/// stopped, the one Start runs next marked.
struct ProfileMenuItems: View {
    let project: Project
    let onStart: (_ profile: String) -> Void

    var body: some View {
        if project.offersEveryService {
            item("All Services", profile: Project.everyService)
        }
        ForEach(project.profiles) { item($0.name, profile: $0.name) }
    }

    private func item(_ title: String, profile: String) -> some View {
        Button { onStart(profile) } label: {
            if project.running && project.activeProfile == profile {
                Label(title, systemImage: "checkmark")
            } else {
                Text(title)
            }
            if !project.running && project.lastProfile == profile {
                Text("Last used")
            }
        }
    }
}
