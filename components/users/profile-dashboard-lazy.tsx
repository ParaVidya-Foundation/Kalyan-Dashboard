"use client"

import dynamic from "next/dynamic"

/** Only the owner needs the editing screens, so visitors of a profile don't download them. */
export const ProfileDashboard = dynamic(() => import("./profile-dashboard").then((m) => m.ProfileDashboard))
