"use client"

import dynamic from "next/dynamic"

/**
 * Next.js sends whatever app/not-found.tsx uses along with every page of the site. So that file uses only
 * this line, and the page itself is loaded when an address really doesn't exist.
 */
export const NotFoundPage = dynamic(() => import("./view"))
