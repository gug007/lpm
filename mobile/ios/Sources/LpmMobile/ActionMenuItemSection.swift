import SwiftUI

/// Where an action runs. Maps to the YAML `type` field (a plain pop-up run omits
/// it, matching the backend default).
enum ActionRunIn: String, CaseIterable, Identifiable {
    case popup, terminal, command, background
    var id: String { rawValue }

    var typeValue: String? {
        switch self {
        case .popup: return nil
        case .terminal: return "terminal"
        case .command: return "command"
        case .background: return "background"
        }
    }

    var title: String {
        switch self {
        case .popup: return "Pop-up window"
        case .terminal: return "New terminal tab"
        case .command: return "Current terminal"
        case .background: return "In the background"
        }
    }

    static func from(_ type: String?) -> ActionRunIn {
        switch type {
        case "terminal": return .terminal
        case "command": return .command
        case "background": return .background
        default: return .popup
        }
    }
}

struct ChildDraft: Identifiable, Equatable {
    let id = UUID()
    /// The item's YAML key on disk, kept so `primary` and saved choices still
    /// point at it after its label changes. Empty for a new item.
    var key = ""
    var label = ""
    var cmd = ""
    var runIn: ActionRunIn = .terminal
    /// It opens a page or a menu of its own, which only the configuration file can say.
    var fileOnly = false

    var title: String {
        let label = label.trimmingCharacters(in: .whitespacesAndNewlines)
        return label.isEmpty ? "Menu item" : label
    }

    /// Named, with nothing to run. An untouched item is none at all.
    var lacksCommand: Bool {
        [label, cmd].map { $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } == [false, true]
    }

    var missingCommand: String {
        fileOnly ? "Edit what \(title) opens in the configuration file, or remove it" : "Say what \(title) runs, or remove it"
    }
}

/// A menu item's name and command. Left with a name alone, it says that the
/// command is missing.
struct ActionMenuItemSection: View {
    @Binding var item: ChildDraft
    let onRemove: () -> Void
    @FocusState private var editing: Bool

    var body: some View {
        Section {
            TextField("Label", text: $item.label)
                .focused($editing)
            TextField("Command", text: $item.cmd, axis: .vertical)
                .lineLimit(1...4)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .font(.system(.callout, design: .monospaced))
                .focused($editing)
            Picker("Runs in", selection: $item.runIn) {
                ForEach(ActionRunIn.allCases) { Text($0.title).tag($0) }
            }
            Button("Remove item", role: .destructive, action: onRemove)
        } header: {
            Text(item.title)
        } footer: {
            if item.lacksCommand, !editing {
                Text(item.missingCommand).foregroundStyle(.orange)
            }
        }
    }
}
