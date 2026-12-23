import EmmyLuaSearch from './emmylua-semantic-search.webm'
import FruitSlots from './fruit-slots.webm'
import LeetCodeCheatsheet from './leetcode-cheatsheet.webm'
import NadeSpace from './nadespace.webm'
import Synthos from './synthos.webm'
import WubbleWords from './wubble-words.webm'

interface PreviewMap {
    [preview: string]: string
}

// clips are optional, projects without one animate their screenshot instead
export default {
    EmmyLuaSearch,
    FruitSlots,
    LeetCodeCheatsheet,
    NadeSpace,
    Synthos,
    WubbleWords
} satisfies PreviewMap as PreviewMap
