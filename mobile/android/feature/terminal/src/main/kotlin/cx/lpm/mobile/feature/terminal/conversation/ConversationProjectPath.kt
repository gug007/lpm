package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.GitSnapshot

/**
 * The path git knows a file a turn changed by: a relative one as it is, else the
 * changed file whose path ends the agent's — the phone isn't told the project's folder.
 */
internal fun conversationProjectPath(path: String, snapshot: GitSnapshot?): String? {
    if (path.isNotEmpty() && !path.startsWith("/") && !path.startsWith("~")) {
        return path.removePrefix("./").takeUnless { it == ".." || it.startsWith("../") }
    }
    return snapshot?.files?.firstOrNull { path.endsWith("/" + it.path) }?.path
}
