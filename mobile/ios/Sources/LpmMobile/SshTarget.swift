import Foundation

/// The server and folder of an SSH project, as the form has them.
struct SshTarget: Equatable {
    var host: String
    var user: String
    var port: Int
    var key: String
    var dir = ""

    /// The map `createSshProject` and `checkSshProject` send.
    var payload: [String: Any] {
        ["host": host, "user": user, "port": port, "key": key, "dir": dir]
    }
}
