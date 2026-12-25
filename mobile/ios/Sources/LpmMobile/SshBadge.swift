import SwiftUI

/// The server an SSH project runs on, beside its name. A host written as
/// user@host shows only the host.
struct SshBadge: View {
    let host: String
    var showsHost = true

    static func server(_ host: String) -> String {
        host.split(separator: "@", omittingEmptySubsequences: false).last.map(String.init) ?? host
    }

    private var server: String { Self.server(host) }

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "server.rack").font(.system(size: 8, weight: .semibold))
            Text(showsHost && !server.isEmpty ? "SSH · \(server)" : "SSH").lineLimit(1)
        }
        .font(.system(size: 10, weight: .medium))
        .foregroundStyle(.secondary)
        .padding(.horizontal, 5)
        .padding(.vertical, 2)
        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 5, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Runs on \(server.isEmpty ? "a server" : server) over SSH")
    }
}
