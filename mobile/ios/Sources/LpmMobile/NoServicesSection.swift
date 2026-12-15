import SwiftUI

extension Project {
    /// What adding a folder on the Mac writes when nothing in it says what to run
    /// (projects_crud.rs `dev_services`).
    static let placeholderServiceCmd = "echo 'configure me'"

    /// The placeholder, when it's the only service the project has.
    var placeholderService: Service? {
        guard allServices.count == 1, let only = allServices.first, !only.hasSystemCmd,
              only.configCmd.trimmingCharacters(in: .whitespacesAndNewlines) == Self.placeholderServiceCmd
        else { return nil }
        return only
    }
}

/// A project whose files named nothing to run got a placeholder service: says so,
/// and offers to add a service or keep the project for terminals only.
struct NoServicesSection: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let placeholder: Service
    @Binding var adding: Bool
    @Binding var removing: Bool

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 10) {
                Label {
                    Text("No services found").font(.body.weight(.semibold))
                } icon: {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                }
                Text("lpm looks for them in package.json, Procfile, compose and other project files.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                HStack(spacing: 10) {
                    Button("Add Service") { adding = true }
                        .buttonStyle(.borderedProminent)
                    Button("Just Terminals") {
                        removing = true
                        model.deleteService(project: project.name, key: placeholder.name)
                    }
                    .buttonStyle(.bordered)
                    .disabled(model.configMutationInFlight)
                }
                .buttonBorderShape(.capsule)
                .controlSize(.small)
            }
            .padding(.vertical, 6)
        }
    }
}

extension View {
    /// The Add Service sheet the no-services section opens, and what to say when
    /// its Just Terminals couldn't remove the placeholder.
    func noServicesSheets(project: Project, adding: Binding<Bool>, removing: Binding<Bool>) -> some View {
        modifier(NoServicesSheets(project: project, adding: adding, removing: removing))
    }
}

private struct NoServicesSheets: ViewModifier {
    @Environment(AppModel.self) private var model
    let project: Project
    @Binding var adding: Bool
    @Binding var removing: Bool

    func body(content: Content) -> some View {
        content
            .sheet(isPresented: $adding) {
                ServiceEditorSheet(project: project, context: .create).environment(model)
            }
            .alert("Couldn't remove the placeholder service", isPresented: Binding(
                get: { removing && model.configMutationError != nil },
                set: { if !$0 { removing = false; model.configMutationError = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(model.configMutationError ?? "")
            }
            .onChange(of: model.configMutationDoneToken) { _, _ in removing = false }
    }
}
