import UniformTypeIdentifiers
import WebKit

/// An action page's own files (PROTOCOL.md, Action popups), fetched from the Mac
/// the way the desktop loads them from beside the page: a page with `files` loads
/// under `base`, so a relative URL in it (`stories/one.mp3`) comes here, and the
/// Mac reads it from the page's folder. A file the Mac can't send answers 404.
@MainActor
final class ActionPageFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "lpm-page"
    static let base = URL(string: "\(scheme)://page/")!

    weak var model: AppModel?
    var project = ""
    /// The latest reply's `files`: a refresh that keeps the page may bring a new one.
    var token: String?
    private var fetches: [ObjectIdentifier: FileFetch] = [:]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url ?? Self.base
        guard url.host == Self.base.host, let token, let model else {
            Self.respond(task, url: url, phase: .failed(""))
            return
        }
        let key = ObjectIdentifier(task)
        let fetch = FileFetch(project: project, candidates: [String(url.path.drop { $0 == "/" })],
                              page: token)
        fetches[key] = fetch
        fetch.onDone = { [weak self] phase in
            guard let fetch = self?.fetches.removeValue(forKey: key) else { return }
            Self.respond(task, url: url, phase: phase)
            fetch.close()
        }
        fetch.start(model: model)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        fetches.removeValue(forKey: ObjectIdentifier(task))?.close()
    }

    func cancelAll() {
        fetches.values.forEach { $0.close() }
        fetches.removeAll()
    }

    /// An HTTP answer, so the page's `fetch` reads `ok` and `status` as from the desktop.
    private static func respond(_ task: WKURLSchemeTask, url: URL, phase: FileFetch.Phase) {
        var status = 404
        var body = Data()
        var headers = ["Cache-Control": "no-store"]
        if case .ready(let file, _, _) = phase,
           let data = try? Data(contentsOf: file, options: .mappedIfSafe) {
            status = 200
            body = data
            headers["Content-Type"] = contentType(file)
        }
        headers["Content-Length"] = String(body.count)
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                             headerFields: headers) else {
            task.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        task.didReceive(response)
        if !body.isEmpty { task.didReceive(body) }
        task.didFinish()
    }

    /// WebKit reads text with no charset, from a page that names none, as Latin-1.
    private static func contentType(_ file: URL) -> String {
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
            ?? "application/octet-stream"
        return mime.hasPrefix("text/") || mime.hasSuffix("/javascript") ? "\(mime); charset=utf-8" : mime
    }
}
