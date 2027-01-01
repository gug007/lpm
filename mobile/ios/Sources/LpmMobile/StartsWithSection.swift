import SwiftUI

/// The profiles a service starts with, in the service editor.
struct StartsWithSection: View {
    let project: Project
    @Binding var picked: [String]

    var body: some View {
        Section {
            ForEach(project.profiles, id: \.name) { profile in
                let on = picked.contains(profile.name)
                Button {
                    if on { picked.removeAll { $0 == profile.name } } else { picked.append(profile.name) }
                } label: {
                    HStack {
                        Text(profile.name).foregroundStyle(.primary)
                        Spacer()
                        if on { Image(systemName: "checkmark").foregroundStyle(.tint) }
                    }
                }
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        } header: {
            Text("Starts with")
        } footer: {
            Text(project.runProfile.map { "Start runs the \($0) profile." } ?? "Start runs every service.")
        }
    }
}
