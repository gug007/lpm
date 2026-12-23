import SwiftUI

/// A changed file no text diff can show: the pictures it was and is, where the Mac
/// can send them, and a note for anything else.
struct BinaryFileRow: View {
    @Environment(AppModel.self) private var model
    /// nil for a file that isn't a picture.
    let picture: ChangedPicture?

    private var canShow: Bool {
        model.client?.hostFeatures.contains(LpmClient.gitPicturesFeature) == true
    }

    var body: some View {
        if let picture, canShow {
            ChangedPictureView(picture: picture)
        } else {
            InlineNote(icon: "doc.badge.gearshape", text: "Binary file")
        }
    }
}
