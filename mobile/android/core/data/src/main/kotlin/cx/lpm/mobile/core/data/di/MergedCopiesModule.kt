package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** The Mac's copies whose pull request has merged. */
@Module
@InstallIn(SingletonComponent::class)
object MergedCopiesModule {
    @Provides
    @IntoSet
    fun mergedCopiesStoreFactory(): SessionStore.Factory = SessionStore.Factory(::MergedCopiesStore)
}
