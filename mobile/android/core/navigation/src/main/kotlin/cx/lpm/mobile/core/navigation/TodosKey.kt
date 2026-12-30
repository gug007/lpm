package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import kotlinx.serialization.Serializable

/** The Mac's to-dos, to tick, order and run with an agent; [project]'s alone when given, the Inbox's for "". */
@Serializable
data class TodosKey(val session: SessionKey = SessionKey.Live, val project: String? = null) : NavKey
