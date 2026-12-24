import Foundation
import Network

/// Whether a computer turned a connection down, as one with nothing listening on the
/// port does. URLSession reports a computer that isn't there with the same "couldn't
/// connect", so only this tells "lpm isn't running" from "asleep, or on another network".
enum PortCheck {
    static func refuses(host: String, port: Int, timeout: TimeInterval = 3, then done: @escaping (Bool) -> Void) {
        guard let port = UInt16(exactly: port).flatMap(NWEndpoint.Port.init(rawValue:)) else { return done(false) }
        let connection = NWConnection(host: NWEndpoint.Host(host), port: port, using: .tcp)
        var waiting: ((Bool) -> Void)? = done
        let finish = { (refused: Bool) in
            guard let reply = waiting else { return }
            waiting = nil
            connection.stateUpdateHandler = nil
            connection.cancel()
            reply(refused)
        }
        connection.stateUpdateHandler = { state in
            switch state {
            case .waiting(.posix(let code)), .failed(.posix(let code)): finish(code == .ECONNREFUSED)
            case .waiting, .failed, .ready, .cancelled: finish(false)
            case .setup, .preparing: break
            @unknown default: break
            }
        }
        connection.start(queue: .main)
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { finish(false) }
    }

    static func refuses(host: String, port: Int) async -> Bool {
        await withCheckedContinuation { answer in
            DispatchQueue.main.async { refuses(host: host, port: port) { answer.resume(returning: $0) } }
        }
    }
}
