package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.OnePasswordItem
import kotlinx.serialization.json.put

/** A service's secrets. Only for a Mac whose `features` has "envSecrets". */
sealed interface WireEnvSecrets {
    fun envSecrets(project: String, values: List<String>, ask: Boolean, reqId: String): String =
        frame("envSecrets") {
            put("project", project)
            putStrings("values", values)
            put("ask", ask)
            put("reqId", reqId)
        }

    fun envSecretSave(project: String, reference: String, secret: String, reqId: String): String =
        frame("envSecretSave") {
            put("project", project)
            put("reference", reference)
            put("secret", secret)
            put("reqId", reqId)
        }

    fun onePasswordItems(project: String, reqId: String): String = frame("onePasswordItems") {
        put("project", project)
        put("reqId", reqId)
    }

    fun onePasswordFields(project: String, item: OnePasswordItem, reqId: String): String =
        frame("onePasswordFields") {
            put("project", project)
            put("item", item.id)
            put("vault", item.vaultId)
            put("reqId", reqId)
        }
}
