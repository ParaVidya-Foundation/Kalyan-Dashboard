// Animation features for framer-motion's <LazyMotion>, split into their own chunk.
// domMax (rather than domAnimation) because the header, chart toggle and hover cards
// use shared-layout animations (layoutId).
import { domMax } from "framer-motion"

export default domMax
