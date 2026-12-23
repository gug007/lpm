import ImageIO
import UIKit

/// Pulls a changed picture's versions off the Mac while its row is on screen,
/// each scaled to what the row needs.
@Observable @MainActor
final class ChangedPictureLoader {
    struct Shown: Equatable {
        let image: UIImage
        /// The picture's own size, however large it's drawn.
        let pixels: CGSize
        let bytes: Int64
        /// The same for the same picture.
        let stamp: Int64
    }

    enum Version: Equatable {
        case loading
        case absent
        case shown(Shown)
        case failed(String)

        var shown: Shown? {
            if case .shown(let shown) = self { return shown }
            return nil
        }

        /// A picture, or one on its way.
        var isPicture: Bool { self == .loading || shown != nil }
    }

    private(set) var versions: [ChangedPicture.Side: Version] = [:]
    @ObservationIgnored private var fetches: [ChangedPicture.Side: FileFetch] = [:]
    @ObservationIgnored private var picture: ChangedPicture?

    /// Pixels on the long side: a full-width row at 3×.
    private nonisolated static let longSide: CGFloat = 1400

    func version(_ side: ChangedPicture.Side) -> Version { versions[side] ?? .loading }

    /// What's shown stays until the new version is here.
    func load(_ picture: ChangedPicture, model: AppModel) {
        stop()
        self.picture = picture
        for side in picture.sides {
            let path = side == .old ? picture.oldPath ?? picture.path : picture.path
            let fetch = FileFetch(project: picture.project, candidates: [picture.path], git: picture.wire(side))
            fetches[side] = fetch
            fetch.onDone = { [weak self, weak fetch] phase in
                guard let self, let fetch, self.fetches[side] === fetch else { return }
                self.fetches[side] = nil
                self.finish(side, fetch, phase, name: (path as NSString).lastPathComponent)
            }
            fetch.start(model: model)
        }
    }

    func stop() {
        fetches.values.forEach { $0.close() }
        fetches = [:]
        picture = nil
    }

    /// The row left the screen: let the pictures go with it.
    func release() {
        stop()
        versions = [:]
    }

    private func finish(_ side: ChangedPicture.Side, _ fetch: FileFetch, _ phase: FileFetch.Phase, name: String) {
        guard case .ready(let url, _, _) = phase else {
            if case .failed(let message) = phase { versions[side] = fetch.missing ? .absent : .failed(message) }
            fetch.close()
            return
        }
        let asked = picture
        Task {
            let drawn = await Task.detached { Self.scaled(url) }.value
            fetch.close()
            guard asked == picture else { return }
            guard let drawn else {
                versions[side] = .failed("\(name) can't be shown here.")
                return
            }
            versions[side] = .shown(Shown(image: drawn.image, pixels: drawn.pixels, bytes: fetch.size, stamp: fetch.mtime))
        }
    }

    private nonisolated static func scaled(_ url: URL) -> (image: UIImage, pixels: CGSize)? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: longSide,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        let about = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
        var pixels = CGSize(width: about?[kCGImagePropertyPixelWidth] as? Int ?? image.width,
                            height: about?[kCGImagePropertyPixelHeight] as? Int ?? image.height)
        // Turned on its side, as a phone's photo often is.
        if (image.width > image.height) != (pixels.width > pixels.height), image.width != image.height {
            pixels = CGSize(width: pixels.height, height: pixels.width)
        }
        return (UIImage(cgImage: image), pixels)
    }
}
