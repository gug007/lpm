import SwiftUI

/// In Duplicate's Options: every copy of the project on ports of its own, so
/// they can all run at once, with where each service's port lands in the copies
/// about to be made. The choice is the original's and saves the moment it's
/// flipped (the desktop's CopyPortsRow). Shown on a Mac that takes it, for a
/// local project with a service on a port.
struct CopyPortsRow: View {
    @Environment(AppModel.self) private var model
    let project: Project
    /// How many copies the sheet is about to make.
    let count: Int

    private var live: Project { model.projects.first { $0.name == project.name } ?? project }

    var body: some View {
        let current = live
        let original = CopyPorts.original(of: current, in: model.projects)
        let services = CopyPorts.portedServices(original)
        if model.canSetCopyPorts, !current.isRemote, !services.isEmpty {
            let on = current.copyPorts != nil
            let step = current.copyPorts ?? CopyPorts.step
            let detail = on
                ? "Every port moves up \(step) for each copy, so they run side by side. Applies to all of \(original.label)'s copies."
                : "Copies use \(original.label)'s ports, so only one can run at a time."
            Toggle(isOn: Binding(get: { on }, set: { model.setCopyPorts(current, on: $0) })) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Give each copy its own ports")
                    Text(detail)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            if on {
                plan(services, original: original, step: step)
            }
        }
    }

    private func plan(_ services: [CopyPorts.PortedService], original: Project, step: Int) -> some View {
        let copies = model.projects.filter { $0.parentName == original.name }
        let slots = CopyPorts.nextSlots(copies: copies, step: step, count: max(count, 1))
        let lines = CopyPorts.lines(services, slots: slots, step: step)
        return VStack(alignment: .leading, spacing: 3) {
            ForEach(Array(services.enumerated()), id: \.element.name) { i, service in
                (Text(lines[i]).font(.system(.footnote, design: .monospaced))
                    + Text(service.fixed ? "  uses \(String(service.port)) itself" : "")
                        .font(.footnote)
                        .foregroundStyle(.orange))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            (Text("Each service gets ")
                + Text("$PORT").font(.system(.footnote, design: .monospaced))
                + Text(", and ")
                + Text("$LPM_PORT_<SERVICE>").font(.system(.footnote, design: .monospaced))
                + Text(" for the others."))
                .font(.footnote)
                .foregroundStyle(.secondary)
                .padding(.top, 2)
        }
        .padding(.vertical, 2)
    }
}
