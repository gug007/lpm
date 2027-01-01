import SwiftUI

enum FolderGone {
    static func text(_ folder: String) -> String {
        "lpm can't find \(folder). It may have been moved or deleted."
    }
}

/// Says that the project's folder is gone, so nothing starts in it. Nothing while
/// it's there.
struct FolderGoneSection: View {
    let project: Project

    var body: some View {
        if let folder = project.folderGone {
            Section {
                Label {
                    Text(FolderGone.text(folder)).font(.subheadline)
                } icon: {
                    Image(systemName: "folder.badge.questionmark").foregroundStyle(.orange)
                }
            } footer: {
                Text("To choose where it is now, open the project in lpm on your computer.")
            }
        }
    }
}
