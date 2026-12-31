import SwiftUI
import UIKit

/// A panel's row that copies `text`, and says so for a moment.
struct PanelCopyRow: View {
    let title: String
    let text: String

    @State private var copied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = text
            Haptics.success()
            copied = true
        } label: {
            Label {
                Text(copied ? "Copied" : title)
            } icon: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc").frame(width: 20)
            }
            .panelRowFrame(true)
        }
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }
}
