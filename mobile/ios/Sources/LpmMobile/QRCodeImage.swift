import CoreImage.CIFilterBuiltins
import SwiftUI

/// `text` as a QR code, drawn sharp at any size. It's only ever read off a
/// screen, so it takes the least error correction and stays the least dense.
struct QRCodeImage: View {
    let text: String

    var body: some View {
        if let image = Self.image(text) {
            Image(uiImage: image)
                .interpolation(.none)
                .resizable()
                .scaledToFit()
                .padding(10)
                .background(.white, in: RoundedRectangle(cornerRadius: 12))
        } else {
            Image(systemName: "qrcode").font(.largeTitle).foregroundStyle(.secondary)
        }
    }

    private static func image(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "L"
        guard let output = filter.outputImage,
              let cg = CIContext().createCGImage(output, from: output.extent)
        else { return nil }
        return UIImage(cgImage: cg)
    }
}
