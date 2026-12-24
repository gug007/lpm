import WebKit
import XCTest
@testable import LpmMobile

@MainActor
final class TerminalSignsTests: XCTestCase {
    /// Claude Code's bullet says by its color how a step went, so it has to take the
    /// color it is given rather than come out as an emoji button.
    func testAgentsSignsKeepTheirColor() async throws {
        let dir = TerminalWebPool.webDir
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 300, height: 300))
        web.loadFileURL(dir.appendingPathComponent("terminal.html"), allowingReadAccessTo: dir)
        let ready = "document.readyState === 'complete' && typeof Terminal === 'function'"
        for _ in 0..<100 {
            if (try? await web.evaluateJavaScript(ready)) as? Bool == true { break }
            try await Task.sleep(for: .milliseconds(100))
        }
        for sign in ["⏺", "⏸", "⏹", "⏵", "ℹ"] {
            let drawn = try await web.evaluateJavaScript(Self.draw(sign)) as? [Int]
            let counts = try XCTUnwrap(drawn)
            XCTAssertGreaterThan(counts[0], 20, "\(sign) draws nothing")
            XCTAssertEqual(counts[1], 0, "\(sign) isn't in its own color")
        }
    }

    /// Draws `sign` in green the way the terminal does; how many pixels it colored,
    /// and how many of those have any red or blue in them.
    private static func draw(_ sign: String) -> String {
        """
        (() => {
          const c = document.createElement('canvas');
          c.width = c.height = 60;
          const x = c.getContext('2d');
          x.fillStyle = '#000'; x.fillRect(0, 0, 60, 60);
          x.fillStyle = '#0f0'; x.font = "30px ui-monospace, 'SF Mono', Menlo, monospace"; x.fillText('\(sign)', 10, 40);
          const d = x.getImageData(0, 0, 60, 60).data;
          let on = 0, off = 0;
          for (let i = 0; i < d.length; i += 4) { if (d[i + 1] > 40) on++; if (d[i] > 40 || d[i + 2] > 40) off++; }
          return [on, off];
        })()
        """
    }
}
