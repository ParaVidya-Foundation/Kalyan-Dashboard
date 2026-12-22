"use client"

import dynamic from "next/dynamic"

/** The editor is the largest script of the site by far, so only the writing pages ever load it. */
export const StudioLoader = dynamic(() => import("./studio").then((m) => m.Studio), {
  ssr: false,
  loading: () => <p role="status" className="min-h-[60vh] p-10 text-center font-inter text-stone-600">Opening the editor…</p>,
})
