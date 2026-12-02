import { create } from "zustand";

// The project whose About is being edited, from its menu or its links' card.
export const useAboutEditor = create<{ project: string | null }>(() => ({ project: null }));

export const openAboutEditor = (project: string) => useAboutEditor.setState({ project });
export const closeAboutEditor = () => useAboutEditor.setState({ project: null });
