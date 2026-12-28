package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.MacSession

/** What the connected Mac can do with an agent's dialog. */
abstract class AgentDialogFeatures internal constructor(private val session: MacSession) {
    internal val client: LpmClient? get() = session.client

    val available: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_FEATURE) == true

    /** The Mac takes a form's tabs, steps, moves, notes and cancel. */
    val formAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_FORM_FEATURE) == true

    /** The Mac writes an answer in a dialog's text box, so the card does without the tab. */
    val inputAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_INPUT_FEATURE) == true

    /** The Mac reads an MCP server's form and fills it in. */
    val mcpFormAvailable: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_MCP_FORM_FEATURE) == true

    /** The Mac reads the question an agent asks before it starts, and answers it. */
    val startAvailable: Boolean
        get() = available &&
            client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_START_FEATURE) == true

    /** The Mac takes words with a permission prompt's yes and no, as Tab amends them. */
    val amendAvailable: Boolean
        get() = inputAvailable &&
            client?.hostFeatures?.contains(LpmClient.AGENT_DIALOG_AMEND_FEATURE) == true
}
