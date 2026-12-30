import SwiftUI

/// The projects a shared automation runs in, each with its own runs, and a dot on
/// the ones that hold something new.
struct AutomationProjectSwitch: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob
    let project: String
    let onPick: (String) -> Void

    var body: some View {
        ScrollViewReader { scroll in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(job.runTargets, id: \.self) { name in
                        chip(name).id(name)
                    }
                }
                .padding(.horizontal, 16)
            }
            .onAppear { scroll.scrollTo(project, anchor: .center) }
        }
        .listRowInsets(EdgeInsets(top: 10, leading: 0, bottom: 10, trailing: 0))
    }

    private func chip(_ name: String) -> some View {
        let on = name == project
        let unread = job.unreadIn?[name] ?? 0
        return Button {
            guard !on else { return }
            Haptics.tap()
            onPick(name)
        } label: {
            HStack(spacing: 6) {
                Text(model.projectLabel(name)).lineLimit(1)
                if unread > 0 {
                    Circle().fill(on ? Color.white : Color.accentColor).frame(width: 7, height: 7)
                }
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(on ? Color.white : Color.primary)
            .padding(.horizontal, 13)
            .padding(.vertical, 7)
            .background(on ? Color.accentColor : Color(.tertiarySystemFill), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(unread > 0 ? "\(model.projectLabel(name)), \(unread) new" : model.projectLabel(name))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
