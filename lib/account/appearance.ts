import type { Preferences } from "./preferences"

/** Text size and motion, kept on the device as well so that they are there from the first paint. */
const KEY = "kalyan-look"
type Look = Pick<Preferences, "textSize" | "motion">

export function applyLook({ textSize, motion }: Look) {
  const { dataset } = document.documentElement
  if (textSize === "normal") delete dataset.text
  else dataset.text = textSize
  if (motion === "auto") delete dataset.motion
  else dataset.motion = motion
  try {
    if (textSize === "normal" && motion === "auto") localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, `${textSize},${motion}`)
  } catch {
    // Storage is switched off: the choice still applies once the account is known.
  }
}

/** Runs in <head>. What it reads can only ever become one of these fixed words. */
export const LOOK_BOOT_SCRIPT = `try{var k=(localStorage.getItem(${JSON.stringify(KEY)})||"").split(","),h=document.documentElement;if(k[0]==="large"||k[0]==="larger")h.dataset.text=k[0];if(k[1]==="reduced")h.dataset.motion="reduced"}catch(e){}`
