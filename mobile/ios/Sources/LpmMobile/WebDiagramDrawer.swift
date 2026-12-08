import UIKit
import WebKit

/// Draws the diagrams agents write as code (Mermaid) with the desktop's own drawing
/// code, on a page nobody sees (web/diagram/): one at a time, each once, as a picture.
@MainActor
final class WebDiagramDrawer: NSObject, DiagramDrawer, WKNavigationDelegate {
    static let shared = WebDiagramDrawer()

    /// How long the page stays after the last diagram.
    private static let idle: Duration = .seconds(30)

    private let kept = NSCache<NSString, DiagramDrawing>()
    private var last: Task<DiagramDrawing?, Never>?
    private var page: WKWebView?
    private var loading: CheckedContinuation<Void, Never>?
    private var closing: Task<Void, Never>?

    private override init() {
        super.init()
        kept.countLimit = 30
        // Room for the largest picture the page makes (4096 pixels a side), and a few more.
        kept.totalCostLimit = 96 * 1024 * 1024
    }

    func drawn(_ code: String, dark: Bool) -> DiagramDrawing? {
        kept.object(forKey: key(code, dark))
    }

    func draw(_ code: String, dark: Bool) async -> DiagramDrawing {
        let before = last
        let turn = Task { () -> DiagramDrawing? in
            _ = await before?.value
            if let known = drawn(code, dark: dark) { return known }
            // Nobody waits for it any more.
            guard !Task.isCancelled, let drawing = await make(code, dark: dark) else { return nil }
            kept.setObject(drawing, forKey: key(code, dark), cost: drawing.picture.map(Self.bytes) ?? 0)
            return drawing
        }
        last = turn
        let drawing = await withTaskCancellationHandler { await turn.value } onCancel: { turn.cancel() }
        return drawing ?? DiagramDrawing()
    }

    private func key(_ code: String, _ dark: Bool) -> NSString { "\(dark)\n\(code)" as NSString }

    /// Nil when the page failed rather than the code, so it's tried again another time.
    private func make(_ code: String, dark: Bool) async -> DiagramDrawing? {
        let page = await openPage()
        defer { closeLater() }
        let arguments: [String: Any] = ["code": code, "colors": Self.colors(dark: dark), "scale": UIScreen.main.scale]
        let answer: Any?
        do {
            answer = try await page.callAsyncJavaScript("return await drawDiagram(code, colors, scale)",
                                                        arguments: arguments, in: nil, contentWorld: .page)
        } catch {
            self.page = nil
            return nil
        }
        guard let answer = answer as? [String: Any], let png = answer["png"] as? String,
              let width = answer["width"] as? Double, width > 0,
              let pixels = Data(base64Encoded: png).flatMap({ UIImage(data: $0)?.cgImage }) else { return DiagramDrawing() }
        let picture = UIImage(cgImage: pixels, scale: CGFloat(pixels.width) / width, orientation: .up)
        // Unpacked off the main thread, rather than on it as it's first shown.
        return DiagramDrawing(await picture.byPreparingForDisplay() ?? picture)
    }

    private static func bytes(_ picture: UIImage) -> Int {
        Int(picture.size.width * picture.scale) * Int(picture.size.height * picture.scale) * 4
    }

    private static func colors(dark: Bool) -> [String: String] {
        let traits = UITraitCollection(userInterfaceStyle: dark ? .dark : .light)
        func hex(_ color: UIColor) -> String { ActionPopupPayload.css(color.resolvedColor(with: traits)) }
        return ["bg": hex(.secondarySystemBackground), "fg": hex(.label), "accent": hex(.systemBlue)]
    }

    // MARK: The page

    private func openPage() async -> WKWebView {
        closing?.cancel()
        if let page { return page }
        let page = WKWebView(frame: CGRect(x: 0, y: 0, width: 800, height: 600))
        page.navigationDelegate = self
        self.page = page
        await withCheckedContinuation { loaded in
            loading = loaded
            let dir = TerminalWebPool.webDir
            page.loadFileURL(dir.appendingPathComponent("diagram/diagram.html"), allowingReadAccessTo: dir)
        }
        return page
    }

    private func closeLater() {
        closing = Task {
            try? await Task.sleep(for: Self.idle)
            if !Task.isCancelled { page = nil }
        }
    }

    private func loadEnded() {
        loading?.resume()
        loading = nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loadEnded() }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { loadEnded() }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loadEnded()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === page { page = nil }
        loadEnded()
    }
}
