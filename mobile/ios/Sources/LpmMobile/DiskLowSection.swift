import SwiftUI

/// On top of the projects list while the Mac is low on disk space: what is free, and
/// freeing what comes back by itself. A Mac too old for that shows what its
/// notification said, until it's closed.
struct DiskLowSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        if let state = model.disk.state, state.low {
            Section {
                VStack(spacing: 12) {
                    words(MacDisk.lowTitle(model.macName), state.line(noun: model.link.noun))
                    if let button = state.button {
                        Button { model.disk.open() } label: {
                            Text(button).font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 26)
                        }
                        .buttonStyle(.borderedProminent)
                        .buttonBorderShape(.capsule)
                        .disabled(!model.link.isReady)
                    }
                }
                .padding(.vertical, 4)
            }
        } else if let notice = model.disk.notice {
            Section {
                HStack(alignment: .top, spacing: 8) {
                    words(notice.title, notice.body)
                    Button { withAnimation { model.disk.closeNotice() } } label: {
                        Image(systemName: "xmark").font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
                            .frame(width: 28, height: 28)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Close")
                }
                .padding(.vertical, 4)
            }
        }
    }

    private func words(_ title: String, _ detail: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "internaldrive")
                .font(.system(size: 19, weight: .medium))
                .foregroundStyle(.orange)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold))
                Text(detail).font(.footnote).foregroundStyle(.secondary).monospacedDigit()
            }
            .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}
