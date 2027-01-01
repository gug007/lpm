import { createContext } from "react";

/** What a rendered file needs to be read aloud, from the viewer that reads it. */
export interface PageReader {
  /** The element the page scrolls in, all of its text inside. */
  pageRef: (el: HTMLElement | null) => void;
  reading: boolean;
  readFromHeading: (heading: Element) => void;
}

/** Null where a file can't be read aloud: the Files tab, or with Read aloud off. */
export const PageReaderContext = createContext<PageReader | null>(null);
