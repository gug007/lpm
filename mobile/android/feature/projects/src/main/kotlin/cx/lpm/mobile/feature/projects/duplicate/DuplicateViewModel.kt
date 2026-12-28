package cx.lpm.mobile.feature.projects.duplicate

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.linkicons.LinkIconStore
import cx.lpm.mobile.core.data.linkicons.SiteIcon
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.allowCopyScripts
import cx.lpm.mobile.core.data.projects.canEditAbout
import cx.lpm.mobile.core.data.projects.canPromptEachCopy
import cx.lpm.mobile.core.data.projects.canSetCopyPorts
import cx.lpm.mobile.core.data.projects.canSetCopyScripts
import cx.lpm.mobile.core.data.projects.loadCopyScripts
import cx.lpm.mobile.core.data.projects.saveCopyScripts
import cx.lpm.mobile.core.data.projects.setCopyPorts
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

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

    /** The Mac takes a task of its own for each copy. */
    val canPromptEachCopy: Boolean get() = projects?.canPromptEachCopy == true

    /** Every project as the Mac lists it, for what the own-ports switch shows. */
    val projectList: StateFlow<List<Project>> = projects?.let { store ->
        store.state
            .map { it.projects }
            .stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                store.state.value.projects
            )
    } ?: MutableStateFlow(emptyList())

    /** The Mac gives each copy its own ports when the sheet's switch says so. */
    val canSetCopyPorts: Boolean get() = projects?.canSetCopyPorts == true

    fun setCopyPorts(project: Project, on: Boolean) {
        projects?.setCopyPorts(project, on)
    }

    /** The scripts each project's copies run, as the Mac last said. */
    val copyScripts: StateFlow<Map<String, CopyScripts>> = projects?.let { store ->
        store.state
            .map { it.copyScripts }
            .stateIn(
                viewModelScope,
                SharingStarted.WhileSubscribed(5_000),
                store.state.value.copyScripts
            )
    } ?: MutableStateFlow(emptyMap())

    /** Null when the Mac runs no scripts for copies. */
    val scriptActions: CopyScriptsActions?
        get() = projects?.takeIf { it.canSetCopyScripts }?.let { store ->
            CopyScriptsActions(
                store::loadCopyScripts,
                store::saveCopyScripts,
                store::allowCopyScripts
            )
        }

    fun duplicate(project: Project, options: DuplicateOptions, runsHere: Boolean) {
        projects?.duplicateProject(project, options, runsHere)
    }

    @AssistedFactory
    interface Factory {
        fun create(sessionKey: SessionKey): DuplicateViewModel
    }
}
