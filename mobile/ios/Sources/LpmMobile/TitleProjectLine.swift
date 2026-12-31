import SwiftUI

/// The project over a tab's title, and what goes on in the tab after it. The project
/// is the one to shorten.
struct TitleProjectLine<Detail: View>: View {
    let project: String
    @ViewBuilder var detail: Detail

    var body: some View {
        HStack(spacing: 3) {
            Text(project)
            if Detail.self != EmptyView.self {
                Text("·")
                detail.layoutPriority(1)
            }
        }
        .font(BarTitleLine.font)
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
}

extension TitleProjectLine where Detail == EmptyView {
    init(project: String) {
        self.init(project: project) { EmptyView() }
    }
}
