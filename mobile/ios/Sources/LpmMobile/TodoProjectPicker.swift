import SwiftUI

/// The project a to-do is for, the Inbox first.
struct TodoProjectPicker: View {
    @Environment(AppModel.self) private var model
    @Binding var project: String

    var body: some View {
        Picker("Project", selection: $project) {
            Text(TodoListing.inbox).tag("")
            ForEach(model.projects, id: \.name) { p in
                Text(model.todoProjectTitle(p.name)).tag(p.name)
            }
        }
    }
}
