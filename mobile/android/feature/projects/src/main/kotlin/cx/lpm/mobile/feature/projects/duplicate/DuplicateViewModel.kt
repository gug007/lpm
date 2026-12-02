package cx.lpm.mobile.feature.projects.duplicate

import androidx.lifecycle.ViewModel
import cx.lpm.mobile.core.data.linkicons.LinkIconStore
import cx.lpm.mobile.core.data.linkicons.SiteIcon
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.canEditAbout
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Duplicates a project with the options its sheet collected. */
@HiltViewModel(assistedFactory = DuplicateViewModel.Factory::class)
class DuplicateViewModel @AssistedInject constructor(
    @Assisted sessionKey: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val projects: ProjectsStore? = sessions[sessionKey]?.store()
    private val icons: LinkIconStore? = sessions[sessionKey]?.store()

    /** The site icons for the links typed into each copy's About. */
    val linkIcons: StateFlow<Map<String, SiteIcon>> = icons?.icons ?: MutableStateFlow(emptyMap())

    fun requestLinkIcon(link: AboutLink) {
        icons?.request(link)
    }

    /** The toggles the sheet opens with, from the desktop's duplicate settings. */
    val defaults: DuplicateOptions get() = projects?.state?.value?.duplicateDefaults
        ?: DuplicateOptions()

    /** The Mac keeps a project's About: the sheet asks for one per copy. */
    val canEditAbout: Boolean get() = projects?.canEditAbout == true

    fun duplicate(project: Project, options: DuplicateOptions) {
        projects?.duplicateProject(project, options)
    }

    @AssistedFactory
    interface Factory {
        fun create(sessionKey: SessionKey): DuplicateViewModel
    }
}
