import SwiftUI

/// A changed picture, before and after: side by side, or one over the other with a
/// slider that moves the line between them or fades from one to the other.
struct ChangedPictureView: View {
    @Environment(AppModel.self) private var model
    let picture: ChangedPicture

    @State private var loader = ChangedPictureLoader()
    @AppStorage(PictureCompare.key) private var way = PictureCompare.sides

    static let height: CGFloat = 200

    private struct Ask: Equatable {
        let picture: ChangedPicture
        let ready: Bool
    }

    var body: some View {
        let old = version(.old), new = version(.new)
        VStack(spacing: 12) {
            if let before = old.shown, let after = new.shown, before.stamp == after.stamp {
                ChangedPictureSide(version: new, label: sameLabel, tone: .secondary)
            } else {
                // There while they load, so the row keeps its height.
                if old.isPicture, new.isPicture {
                    Picker("Compare the pictures", selection: $way) {
                        ForEach(PictureCompare.allCases) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                if way != .sides, let before = old.shown, let after = new.shown {
                    ChangedPictureLayers(before: before, after: after, way: way)
                } else {
                    sides(old, new)
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .task(id: Ask(picture: picture, ready: model.connection == .ready)) {
            if model.connection == .ready { loader.load(picture, model: model) }
        }
        .onDisappear { loader.release() }
    }

    private func sides(_ old: ChangedPictureLoader.Version, _ new: ChangedPictureLoader.Version) -> some View {
        HStack(alignment: .top, spacing: 12) {
            if old != .absent {
                ChangedPictureSide(version: old, label: new == .absent ? "Deleted" : "Before", tone: .red)
            }
            if new != .absent || old == .absent {
                ChangedPictureSide(version: new, label: old == .absent ? "Added" : "After", tone: .green)
            }
        }
    }

    private func version(_ side: ChangedPicture.Side) -> ChangedPictureLoader.Version {
        picture.sides.contains(side) ? loader.version(side) : .absent
    }

    private var sameLabel: String {
        guard let old = picture.oldPath, old != picture.path else { return "Same picture" }
        return "Same picture (was \((old as NSString).lastPathComponent))"
    }
}
