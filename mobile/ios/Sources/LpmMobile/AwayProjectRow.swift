import SwiftUI

/// A project last seen on a computer that isn't connected. It only shows that the
/// project is there: nothing about it is live, and it can't be opened.
struct AwayProjectRow: View {
    let project: Project

    var body: some View {
        HStack {
            Circle()
                .strokeBorder(Color.secondary, lineWidth: 1.5)
                .frame(width: 8, height: 8)
                .frame(width: 14)
            Text(project.label)
            Spacer()
        }
        .foregroundStyle(.secondary)
        .opacity(0.65)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(project.label), not connected")
    }
}
