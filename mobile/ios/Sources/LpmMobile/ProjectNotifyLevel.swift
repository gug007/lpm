import SwiftUI

/// How much each of the Mac's projects is heard about.
enum ProjectNotifyLevel: String, CaseIterable, Identifiable {
    case all, waiting, off

    var id: String { rawValue }

    /// Whether a Waiting notification about `project` is heard: notifications and the
    /// Waiting switch on, and the project, or the original a copy (`parent`) follows,
    /// not turned off.
    static func hearsWaiting(enabled: Bool, waiting: Bool, levels: [String: String],
                             project: String, parent: String?) -> Bool {
        guard enabled, waiting else { return false }
        return (levels[project] ?? parent.flatMap { levels[$0] }) != off.rawValue
    }

    var label: String {
        switch self {
        case .all: return "All"
        case .waiting: return "Only when it needs me"
        case .off: return "Off"
        }
    }
}

/// The three levels as a picker's choices.
struct ProjectNotifyChoices: View {
    var body: some View {
        ForEach(ProjectNotifyLevel.allCases) { level in
            Text(level.label).tag(level)
        }
    }
}

/// How much of a project this phone hears, the same choice as Settings ›
/// Notifications, in the project's menu. Off while notifications are off there.
struct ProjectNotifyMenu: View {
    @Environment(AppModel.self) private var model
    let project: Project

    var body: some View {
        Menu {
            Picker("Notifications", selection: model.notifyLevel(of: project.name)) {
                ProjectNotifyChoices()
            }
        } label: {
            Label("Notifications", systemImage: "bell")
        }
        .disabled(!model.notifyEnabled)
    }
}

extension AppModel {
    func notifyLevel(of project: String) -> Binding<ProjectNotifyLevel> {
        Binding {
            ProjectNotifyLevel(rawValue: self.notifyProjectLevels[project] ?? "") ?? .all
        } set: { level in
            self.notifyProjectLevels[project] = level == .all ? nil : level.rawValue
        }
    }
}
