import UIKit

/// How a site's icon reads against the list, as the desktop judges it
/// (src/iconTone.ts). Some are drawn for one background only: GitHub's is a black
/// octocat on nothing, made for light browser tabs.
struct IconTone: Equatable {
    /// A square of its own, whatever it holds: it reads on any background.
    var tile: Bool
    /// One gray tone on clear ground: drawn in the label color instead.
    var glyph: Bool
    /// How much of it shows against a dark and a light background, 0 to 1.
    var onDark: Double
    var onLight: Double

    enum Look { case plain, tint, plate }

    /// A glyph takes the label color; an icon that would all but vanish on this
    /// background sits on a small plate of the label color.
    func look(dark: Bool) -> Look {
        if tile { return .plain }
        if glyph { return .tint }
        return (dark ? onDark : onLight) < 0.15 ? .plate : .plain
    }

    /// The side the icon is drawn at to be measured, in pixels.
    static let side = 32

    private static func linear(_ v: UInt8) -> Double {
        let c = Double(v) / 255
        return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
    }

    /// The tone of an icon from its RGBA pixels, not premultiplied.
    static func of(rgba px: [UInt8]) -> IconTone {
        var clear = 0, solid = 0, colorful = 0, dark = 0, light = 0, seenOnDark = 0, seenOnLight = 0
        var i = 0
        while i + 3 < px.count {
            defer { i += 4 }
            let a = px[i + 3]
            if a < 32 { clear += 1 }
            if a < 128 { continue }
            solid += 1
            let r = px[i], g = px[i + 1], b = px[i + 2]
            if Int(max(r, g, b)) - Int(min(r, g, b)) > 48 { colorful += 1 }
            let y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
            if y < 0.2 { dark += 1 } else if y > 0.5 { light += 1 }
            if y > 0.07 { seenOnDark += 1 }
            if y < 0.45 { seenOnLight += 1 }
        }
        guard solid > 0 else { return IconTone(tile: false, glyph: false, onDark: 1, onLight: 1) }
        let n = Double(solid)
        return IconTone(
            tile: Double(clear) / Double(px.count / 4) < 0.1,
            glyph: Double(colorful) / n < 0.15 && Double(min(dark, light)) / n < 0.08,
            onDark: Double(seenOnDark) / n,
            onLight: Double(seenOnLight) / n
        )
    }

    /// Measures an icon by drawing it small; nil if it can't be drawn.
    static func measure(_ image: UIImage) -> IconTone? {
        image.cgImage.flatMap(measure(cg:))
    }

    static func measure(cg: CGImage) -> IconTone? {
        var px = [UInt8](repeating: 0, count: side * side * 4)
        let drew = px.withUnsafeMutableBytes { buf -> Bool in
            guard let ctx = CGContext(
                data: buf.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            ctx.interpolationQuality = .high
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: side, height: side))
            return true
        }
        guard drew else { return nil }
        for i in stride(from: 0, to: px.count, by: 4) where px[i + 3] > 0 && px[i + 3] < 255 {
            let a = Double(px[i + 3])
            for c in i..<(i + 3) { px[c] = UInt8(min(255, (Double(px[c]) * 255 / a).rounded())) }
        }
        return of(rgba: px)
    }
}
