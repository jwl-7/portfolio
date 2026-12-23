import { RefObject, useEffect } from 'react'
import prefersReducedMotion from '@utils/prefersReducedMotion'

const MAX_TILT = 6

// feeds pointer position into css vars for a 3d tilt (--rx / --ry) + glare (--gx / --gy)
export function useTilt(ref: RefObject<HTMLElement | null>) {
    useEffect(() => {
        const element = ref.current
        const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
        if (!element || !hasFinePointer || prefersReducedMotion()) return

        let frame = 0
        const handlePointerMove = (event: PointerEvent) => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => {
                const rect = element.getBoundingClientRect()
                const x = (event.clientX - rect.left) / rect.width
                const y = (event.clientY - rect.top) / rect.height

                element.style.setProperty('--rx', `${((0.5 - y) * 2 * MAX_TILT).toFixed(2)}deg`)
                element.style.setProperty('--ry', `${((x - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`)
                element.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
                element.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
            })
        }
        const handlePointerLeave = () => {
            cancelAnimationFrame(frame)
            element.style.removeProperty('--rx')
            element.style.removeProperty('--ry')
        }

        element.addEventListener('pointermove', handlePointerMove)
        element.addEventListener('pointerleave', handlePointerLeave)
        return () => {
            cancelAnimationFrame(frame)
            element.removeEventListener('pointermove', handlePointerMove)
            element.removeEventListener('pointerleave', handlePointerLeave)
        }
    }, [ref])
}
