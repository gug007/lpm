import SwiftUI

struct CheckingCopiesLine: View {
    var body: some View {
        HStack(spacing: 10) {
            ProgressView()
            Text("Checking for unsaved work…").foregroundStyle(.secondary)
        }
    }
}
