package cx.lpm.mobile.feature.projects.services

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.feature.projects.R

/** Why the service can't be saved yet, in words; null when it can. */
@Composable
internal fun ServiceDraft.problemText(otherServices: List<String>): String? {
    val words = when (validationError(otherServices) ?: return null) {
        ServiceDraftError.NoName -> R.string.service_no_name
        ServiceDraftError.NameTaken -> R.string.service_name_taken
        ServiceDraftError.NoCommand -> R.string.service_no_command
        ServiceDraftError.BadPort -> R.string.service_bad_port
    }
    return stringResource(words)
}
