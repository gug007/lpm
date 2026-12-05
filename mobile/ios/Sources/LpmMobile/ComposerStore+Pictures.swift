import Foundation

extension ComposerStore {
    /// A prompt's pictures, attached again to send it once more: their chips now, in
    /// the prompt's order, each filled in as `load` brings it from the Mac.
    func addPictures(_ count: Int, load: @escaping @MainActor (Int) async -> Data?) {
        for index in 0..<count {
            let id = reserveImagePlaceholder()
            Task { [weak self] in
                let data = await load(index)
                guard let self else { return }
                if data == nil { uploadError = "Couldn't add the image." }
                fillImageUpload(id, data: data)
            }
        }
    }
}
