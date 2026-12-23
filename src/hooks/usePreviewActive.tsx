import { RefObject, useEffect, useState } from 'react'
import prefersReducedMotion from '@utils/prefersReducedMotion'

// true while an element is hovered, or mostly in view on devices that can't hover
export function usePreviewActive(ref: RefObject<HTMLElement | null>): boolean {
    const [isActive, setIsActive] = useState(false)

    useEffect(() => {
        const element = ref.current
        if (!element || prefersReducedMotion()) return

        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
            const observer = new IntersectionObserver(
                ([entry]) => setIsActive(entry.isIntersecting),
                { threshold: 0.6 }
            )
            observer.observe(element)
            return () => observer.disconnect()
        }

        const activate = () => setIsActive(true)
        const deactivate = () => setIsActive(false)
        element.addEventListener('pointerenter', activate)
        element.addEventListener('pointerleave', deactivate)
        return () => {
            element.removeEventListener('pointerenter', activate)
            element.removeEventListener('pointerleave', deactivate)
        }
    }, [ref])

    return isActive
}
