import styles from './Particles.module.sass'
import { useEffect, useRef } from 'react'
import burst from '@utils/burst'
import prefersReducedMotion from '@utils/prefersReducedMotion'

const COUNT = 80
const COUNT_MOBILE = 30
const REPEL_RADIUS = 140
const REPEL_FORCE = 900
const LINK_RADIUS = 220
const LINK_DISTANCE = 120
const PARALLAX = 30

interface Particle {
    x: number
    y: number
    vx: number
    vy: number
    driftX: number
    driftY: number
    depth: number
}

const random = (min: number, max: number): number => min + Math.random() * (max - min)

export default function Particles() {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return

        const reducedMotion = prefersReducedMotion()
        const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

        let width = 0
        let height = 0
        let color = ''
        let frame = 0
        let lastTime = 0
        let particles: Particle[] = []
        const pointer = { x: 0, y: 0, isInside: false }
        const shift = { x: 0, y: 0 }

        const spawn = (): Particle => {
            const driftX = random(-12, 12)
            const driftY = random(-12, 12)
            return {
                x: random(0, width),
                y: random(0, height),
                vx: driftX,
                vy: driftY,
                driftX,
                driftY,
                depth: random(0.3, 1)
            }
        }

        // near particles (higher depth) shift further with the pointer
        const screenX = (particle: Particle): number => particle.x - shift.x * particle.depth * PARALLAX
        const screenY = (particle: Particle): number => particle.y - shift.y * particle.depth * PARALLAX

        const update = (dt: number) => {
            const targetX = pointer.isInside ? pointer.x / width * 2 - 1 : 0
            const targetY = pointer.isInside ? pointer.y / height * 2 - 1 : 0
            shift.x += (targetX - shift.x) * Math.min(1, dt * 4)
            shift.y += (targetY - shift.y) * Math.min(1, dt * 4)

            for (const particle of particles) {
                if (pointer.isInside) {
                    const dx = screenX(particle) - pointer.x
                    const dy = screenY(particle) - pointer.y
                    const distance = Math.hypot(dx, dy) || 1
                    if (distance < REPEL_RADIUS) {
                        const force = (1 - distance / REPEL_RADIUS) * REPEL_FORCE * dt
                        particle.vx += dx / distance * force
                        particle.vy += dy / distance * force
                    }
                }

                // settle back into the original drift
                particle.vx += (particle.driftX - particle.vx) * Math.min(1, dt * 2.5)
                particle.vy += (particle.driftY - particle.vy) * Math.min(1, dt * 2.5)
                particle.x += particle.vx * dt
                particle.y += particle.vy * dt

                // wrap past the parallax margin so nothing pops in or out on screen
                if (particle.x < -PARALLAX) particle.x = width + PARALLAX
                else if (particle.x > width + PARALLAX) particle.x = -PARALLAX
                if (particle.y < -PARALLAX) particle.y = height + PARALLAX
                else if (particle.y > height + PARALLAX) particle.y = -PARALLAX
            }
        }

        const drawLine = (x1: number, y1: number, x2: number, y2: number, alpha: number) => {
            ctx.globalAlpha = alpha
            ctx.beginPath()
            ctx.moveTo(x1, y1)
            ctx.lineTo(x2, y2)
            ctx.stroke()
        }

        const draw = () => {
            ctx.clearRect(0, 0, width, height)
            ctx.fillStyle = color
            ctx.strokeStyle = color

            const points = particles.map(particle => ({
                x: screenX(particle),
                y: screenY(particle),
                depth: particle.depth
            }))

            for (const { x, y, depth } of points) {
                ctx.globalAlpha = 0.2 + depth * 0.5
                ctx.beginPath()
                ctx.arc(x, y, 0.8 + depth * 1.6, 0, Math.PI * 2)
                ctx.fill()
            }

            // constellation around the pointer
            if (pointer.isInside) {
                const nearby = points
                    .map(point => ({ ...point, distance: Math.hypot(point.x - pointer.x, point.y - pointer.y) }))
                    .filter(point => point.distance < LINK_RADIUS)

                nearby.forEach((point, i) => {
                    const strength = 1 - point.distance / LINK_RADIUS
                    drawLine(point.x, point.y, pointer.x, pointer.y, strength * 0.5)
                    for (const other of nearby.slice(i + 1)) {
                        const distance = Math.hypot(point.x - other.x, point.y - other.y)
                        if (distance > LINK_DISTANCE) continue
                        drawLine(point.x, point.y, other.x, other.y, (1 - distance / LINK_DISTANCE) * 0.5)
                    }
                })
            }
            ctx.globalAlpha = 1
        }

        const loop = (time: number) => {
            const dt = Math.min((time - lastTime) / 1000, 0.05)
            lastTime = time
            update(dt)
            draw()
            frame = requestAnimationFrame(loop)
        }

        const start = () => {
            if (frame) return
            lastTime = performance.now()
            frame = requestAnimationFrame(loop)
        }

        const stop = () => {
            cancelAnimationFrame(frame)
            frame = 0
        }

        const readColor = () => {
            color = getComputedStyle(canvas).getPropertyValue('--bg-main').trim()
            draw()
        }

        const resize = () => {
            if (!canvas.clientWidth || !canvas.clientHeight) return
            const dpr = window.devicePixelRatio || 1
            const scaleX = width ? canvas.clientWidth / width : 1
            const scaleY = height ? canvas.clientHeight / height : 1
            width = canvas.clientWidth
            height = canvas.clientHeight
            canvas.width = width * dpr
            canvas.height = height * dpr
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

            if (!particles.length) {
                particles = Array.from({ length: width <= 768 ? COUNT_MOBILE : COUNT }, spawn)
            } else {
                for (const particle of particles) {
                    particle.x *= scaleX
                    particle.y *= scaleY
                }
            }
            draw()
        }

        const handlePointerMove = (event: PointerEvent) => {
            const rect = canvas.getBoundingClientRect()
            pointer.x = event.clientX - rect.left
            pointer.y = event.clientY - rect.top
            pointer.isInside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height
        }
        const handlePointerLeave = () => { pointer.isInside = false }

        const handleClick = (event: MouseEvent) => {
            // keyboard-triggered clicks have no position
            if (event.detail && (event.target as Element).closest('#home')) burst(event.clientX, event.clientY)
        }

        readColor()
        const resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(canvas)

        const visibilityObserver = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !reducedMotion) start()
            else stop()
        })
        visibilityObserver.observe(canvas)

        const root = document.documentElement
        root.addEventListener('themeChange', readColor)
        window.addEventListener('click', handleClick)
        if (hasFinePointer && !reducedMotion) {
            window.addEventListener('pointermove', handlePointerMove)
            root.addEventListener('pointerleave', handlePointerLeave)
        }

        return () => {
            stop()
            resizeObserver.disconnect()
            visibilityObserver.disconnect()
            root.removeEventListener('themeChange', readColor)
            window.removeEventListener('click', handleClick)
            window.removeEventListener('pointermove', handlePointerMove)
            root.removeEventListener('pointerleave', handlePointerLeave)
        }
    }, [])

    return <canvas ref={canvasRef} className={styles.particles} aria-hidden="true" />
}
