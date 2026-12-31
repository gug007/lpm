package cx.lpm.mobile.feature.config.add

import cx.lpm.mobile.core.model.trimmingWhitespace

/** What a line in the Host field names; [port] is 0 when it names none. */
data class SshHostLine(
    val host: String,
    val user: String = "",
    val port: Int = 0,
    val key: String = ""
)

/** Why a line in the Host field can't be taken. */
sealed interface SshHostProblem {
    /** An ssh option lpm has nowhere to keep, such as -J. */
    data class Option(val option: String) : SshHostProblem

    data object Unreadable : SshHostProblem
}

/**
 * What the Host field of an SSH project takes besides a host: the line people have for a
 * server, `ssh -p 2222 deploy@web-1`, `deploy@web-1` or `web-1:2222`. Null when it is a
 * host by itself or can't be read. Mirrors the desktop's sshTarget.ts and sshHostLine.ts.
 */
fun readSshHostLine(text: String): SshHostLine? {
    val line = text.trimmingWhitespace()
    return if (PLAIN_HOST.matches(line)) null else parse(line)
}

/** Null for a host or a good line. */
fun sshHostProblem(text: String): SshHostProblem? {
    val line = text.trimmingWhitespace()
    if (PLAIN_HOST.matches(line) || parse(line) != null) return null
    val option = line.split(SPACES).firstOrNull { UNKEPT_OPTION.containsMatchIn(it) }
    return option?.let { SshHostProblem.Option(it.take(2)) } ?: SshHostProblem.Unreadable
}

private val SPACES = Regex("""\s+""")
private val UNKEPT_OPTION = Regex("""^-[^pli]""")
private val KEPT_OPTION = Regex("""^-([pli])(.*)$""")
private val PLAIN_HOST =
    Regex("""(?:[^\s@/\[\]:]+|[^\s@/\[\]]*:[^\s@/\[\]]*:[^\s@/\[\]]*)?""")

/** An IPv6 address has several colons, so its port needs brackets around the address. */
private val BRACKETED = Regex("""^\[([^\[\]]+)](?::([0-9]+))?$""")
private val HOST_AND_PORT = Regex("""^([^:]+):([0-9]+)$""")
private const val MAX_PORT = 65_535

private fun parse(line: String): SshHostLine? {
    val words = ArrayDeque(line.split(SPACES))
    if (words.size > 1 && words.first() == "ssh") words.removeFirst()
    val options = mutableMapOf<String, String>()
    var destination: String? = null
    while (words.isNotEmpty()) {
        val word = words.removeFirst()
        val option = KEPT_OPTION.find(word)
        if (option != null) {
            val (name, value) = option.destructured
            options[name] = value.ifEmpty { words.removeFirstOrNull() ?: return null }
        } else if (destination != null || word.startsWith("-")) {
            return null
        } else {
            destination = word
        }
    }
    val target = destination?.let(::place) ?: return null
    val port = options["p"]?.let { port(it) ?: return null } ?: target.port
    return target.copy(
        user = target.user.ifEmpty { options["l"].orEmpty() },
        port = port,
        key = options["i"].orEmpty()
    )
}

private fun place(destination: String): SshHostLine? {
    val user = destination.substringBeforeLast("@", "")
    val host = destination.substringAfterLast("@")
    val named = BRACKETED.find(host) ?: HOST_AND_PORT.find(host)
    val address = named?.groupValues?.get(1) ?: host
    val typedPort = named?.groupValues?.get(2).orEmpty()
    val port = if (typedPort.isEmpty()) 0 else port(typedPort)
    val unreadable = "/" in destination || address.isEmpty() || (named == null && "[" in host) ||
        (user.isEmpty() && "@" in destination)
    return if (unreadable || port == null) null else SshHostLine(address, user, port)
}

private fun port(text: String): Int? = text.takeIf { t -> t.all { it in '0'..'9' } }
    ?.toIntOrNull()?.takeIf { it in 1..MAX_PORT }
