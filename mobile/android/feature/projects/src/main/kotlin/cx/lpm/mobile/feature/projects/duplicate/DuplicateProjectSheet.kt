package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.forCopies
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.projects.about.ProvideLinkIcons

/**
 * The duplicate options sheet wired to the project's session, for another screen to
 * present — the composer's "Run in N duplicates" seeds it with its [run]. [onDuplicate]
 * gets the prompt as edited here, with its files, once the duplicate has gone out.
 * With [again] it opens as it was when the Mac made none of its copies.
 */
@Composable
fun DuplicateProjectSheet(
    project: Project,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    session: SessionKey = SessionKey.Live,
    run: DuplicateRun? = null,
    again: DuplicateOptions? = null,
    onDuplicate: (body: String) -> Unit = {}
) {
    PresentationScope {
        AppAppearance {
            DuplicateProjectContent(
                project = project,
                session = session,
                run = run,
                again = again,
                onDuplicate = onDuplicate,
                onDismiss = onDismiss,
                modifier = modifier
            )
        }
    }
}

@Composable
private fun DuplicateProjectContent(
    project: Project,
    session: SessionKey,
    run: DuplicateRun?,
    again: DuplicateOptions?,
    onDuplicate: (body: String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: DuplicateViewModel = hiltViewModel<DuplicateViewModel, DuplicateViewModel.Factory>(
        creationCallback = { it.create(session) }
    )
) {
    val projects by viewModel.projectList.collectAsStateWithLifecycle()
    val scripts by viewModel.copyScripts.collectAsStateWithLifecycle()
    ProvideLinkIcons(viewModel.linkIcons, viewModel::requestLinkIcon) {
        DuplicateOptionsSheet(
            project = project,
            defaults = viewModel.defaults,
            onConfirm = {
                val copies = if (run != null) it.forCopies(run, project) else it
                viewModel.duplicate(project, copies, runsHere = run != null)
                onDuplicate(run?.body(it.prompt).orEmpty())
            },
            onDismiss = onDismiss,
            modifier = modifier,
            run = run,
            again = again,
            canEditAbout = viewModel.canEditAbout,
            canPromptEachCopy = viewModel.canPromptEachCopy,
            projects = projects,
            onCopyPorts = if (viewModel.canSetCopyPorts) viewModel::setCopyPorts else null,
            scripts = scripts[project.name],
            scriptActions = viewModel.scriptActions
        )
    }
}
