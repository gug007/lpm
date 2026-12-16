import SwiftUI

/// Duplicate's Advanced section, closed each time the sheet opens: the scripts
/// every copy of the project runs once it's made and before it's deleted. The
/// choice is the original's and saves when a field is left (the desktop's
/// CopyScriptsSection). Shown on a Mac that takes it, once the sheet has read
/// them: an empty section never appears, so it can't ask for them itself.
struct CopyScriptsSection: View {
    @Environment(AppModel.self) private var model
    let project: Project
    @Binding var draft: CopyScriptsDraft

    @State private var open = false
    @FocusState private var focus: CopyScriptField?

    private var original: Project { CopyPorts.original(of: project, in: model.projects) }

    var body: some View {
        Group {
            if model.canSetCopyScripts, !project.isRemote, let scripts = model.copyScripts[project.name] {
                Section {
                    DisclosureGroup(isExpanded: $open) {
                        if scripts.held { heldRow }
                        field(.setup, scripts.setup, text: $draft.setup)
                        field(.cleanup, scripts.cleanup, text: $draft.cleanup)
                    } label: {
                        LabeledContent("Advanced") {
                            if !open {
                                Text(scripts.summary)
                                    .foregroundStyle(scripts.held ? Color.orange : Color.secondary)
                            }
                        }
                    }
                } footer: {
                    if open {
                        Text("Both run for every copy of \(original.label), however it's made or deleted. $LPM_PROJECT_NAME is the copy's name and $LPM_ORIGINAL_ROOT is \(original.label)'s folder.")
                    }
                }
            }
        }
        .onChange(of: focus) { old, _ in
            if old != nil { model.saveCopyScripts(project, draft) }
        }
    }

    private var heldRow: some View {
        HStack(spacing: 10) {
            Image(systemName: "exclamationmark.shield").foregroundStyle(.orange)
            Text("The scripts in this repo's .lpm.yml don't run until you allow them.")
                .font(.footnote)
                .foregroundStyle(.secondary)
            Spacer(minLength: 0)
            Button("Allow") { model.allowCopyScripts(project) }
                .font(.subheadline.weight(.medium))
                .buttonStyle(.borderless)
        }
    }

    private func field(_ kind: CopyScriptField, _ script: CopyScript, text: Binding<String?>) -> some View {
        let value = text.wrappedValue ?? script.command
        let fromRepo = !script.repo.isEmpty
            && value.trimmingCharacters(in: .whitespacesAndNewlines) == script.repo
        return VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(kind.title)
                Spacer(minLength: 8)
                if fromRepo {
                    Text("From .lpm.yml").font(.footnote).foregroundStyle(.secondary)
                } else if !script.repo.isEmpty {
                    Button("Use the one in .lpm.yml") {
                        text.wrappedValue = script.repo
                        model.saveCopyScripts(project, draft)
                    }
                    .font(.footnote)
                    .buttonStyle(.borderless)
                }
            }
            Text(kind.hint)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            TextField(kind.placeholder, text: Binding(get: { value }, set: { text.wrappedValue = $0 }), axis: .vertical)
                .focused($focus, equals: kind)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .font(.system(.body, design: .monospaced))
                .accessibilityLabel(kind.title)
        }
    }
}

enum CopyScriptField: Hashable {
    case setup, cleanup

    var title: String { self == .setup ? "Setup script" : "Cleanup script" }
    var hint: String {
        self == .setup ? "Runs in the copy once it's made, before anything starts in it."
            : "Runs in the copy just before it's deleted."
    }
    var placeholder: String { self == .setup ? "e.g. npm run db:create" : "e.g. npm run db:drop" }
}
