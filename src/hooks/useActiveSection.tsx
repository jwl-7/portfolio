import { useEffect, useState } from 'react'

// id of the section currently being read, for highlighting its nav link
export function useActiveSection(ids: string[]): string {
    const [active, setActive] = useState(ids[0])

    useEffect(() => {
        const update = () => {
            const line = window.innerHeight * 0.4
            const isAtBottom = window.scrollY > 0
                && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2

            // the last section can be too short to ever reach the line
            const current = isAtBottom
                ? ids[ids.length - 1]
                : ids.findLast(id => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line)
            setActive(current ?? ids[0])
        }

        update()
        window.addEventListener('scroll', update, { passive: true })
        window.addEventListener('resize', update)
        return () => {
            window.removeEventListener('scroll', update)
            window.removeEventListener('resize', update)
        }
    }, [ids])

    return active
}
