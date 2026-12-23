package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.OnePasswordItem
import cx.lpm.mobile.core.protocol.Wire

// A service's secrets: where each reference leads, keeping one, and 1Password's lists.

fun LpmClient.requestEnvSecrets(
    project: String,
    values: List<String>,
    ask: Boolean,
    reqId: String
) = send(Wire.envSecrets(project, values, ask, reqId))

fun LpmClient.saveEnvSecret(project: String, reference: String, secret: String, reqId: String) =
    send(Wire.envSecretSave(project, reference, secret, reqId))

fun LpmClient.requestOnePasswordItems(project: String, reqId: String) =
    send(Wire.onePasswordItems(project, reqId))

fun LpmClient.requestOnePasswordFields(project: String, item: OnePasswordItem, reqId: String) =
    send(Wire.onePasswordFields(project, item, reqId))
