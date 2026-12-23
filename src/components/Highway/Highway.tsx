import styles from './Highway.module.sass'
import { useEffect, useRef } from 'react'
import prefersReducedMotion from '@utils/prefersReducedMotion'

// all distances are in lane widths so the scene scales with the canvas
const LANES = 4
const SHOULDER = 0.35
const ROAD_WIDTH = LANES + SHOULDER * 2
const CAR_WIDTH = 0.52
const CAR_LENGTH = 1.05
const PLAYER_WIDTH = 0.6
const PLAYER_LENGTH = 1.2
const PLAYER_Y = 0.72
const CRUISE_SPEED = 9
const BOOST_SPEED = 14
const LOOKAHEAD = 1.8
const MAX_TRAFFIC = 9

// manual driving
const BRAKE_SPEED = 5
const CRASH_SECONDS = 1.2
const GRACE_SECONDS = 1.5
const IDLE_SECONDS = 5
const SWIPE_PX = 24
const METERS_PER_LANE = 3.7
const BEST_SCORE_KEY = 'highway-best'

// dispatched on window to put a visitor behind the wheel
export const DRIVE_EVENT = 'highwayDrive'

// muscle car paint jobs, one picked per page load
const PLAYER_PAINTS = [
    { body: '#e8343f', stripe: '#f8f9fa' },
    { body: '#2fbf71', stripe: '#f8f9fa' },
    { body: '#2f80ed', stripe: '#f8f9fa' },
    { body: '#ffc531', stripe: '#1a1a1a' }
]
const TRAFFIC_COLORS = ['#ff6188', '#ffd866', '#a9dc76', '#ab9df2', '#fc9867', '#e9ecef', '#82bfff']

interface Car {
    lane: number
    y: number
    speed: number
    desiredSpeed: number
    color: string
}

interface Player {
    lane: number
    x: number
    speed: number
    tilt: number
    cooldown: number
}

const laneCenter = (lane: number): number => SHOULDER + lane + 0.5
const laneAt = (x: number): number => Math.max(0, Math.min(LANES - 1, Math.round(x - SHOULDER - 0.5)))
const random = (min: number, max: number): number => min + Math.random() * (max - min)

// storage throws when a visitor blocks site data, the best score just won't stick
const loadBest = (): number => {
    try {
        return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0
    } catch {
        return 0
    }
}
const storeBest = (score: number) => {
    try {
        localStorage.setItem(BEST_SCORE_KEY, String(score))
    } catch { /* not worth interrupting the drive */ }
}

export default function Highway() {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        if (!canvas || !ctx) return

        let unit = 1
        let viewHeight = 6
        let scroll = 0
        let spawnTimer = 0
        let isBoosting = false
        let boostTimeout = 0
        let frame = 0
        let lastTime = 0

        let isManual = false
        let distance = 0
        let best = loadBest()
        let crashTimer = 0
        let graceTimer = 0
        let idleTimer = 0
        let swipeStart: number | null = null
        let hasSwiped = false
        const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
        const heldKeys = new Set<string>()
        const reducedMotion = prefersReducedMotion()

        const traffic: Car[] = []
        let paintIndex = Math.floor(Math.random() * PLAYER_PAINTS.length)
        const player: Player = { lane: 1, x: laneCenter(1), speed: CRUISE_SPEED, tilt: 0, cooldown: 0 }
        const playerY = () => viewHeight * PLAYER_Y
        const playerLanes = () => new Set([player.lane, laneAt(player.x)])

        // nearest car ahead of y in a lane, optionally counting the player as a car
        // gaps are bumper to bumper, so they account for both cars' lengths
        const findLeader = (lane: number, y: number, length: number, includePlayer: boolean) => {
            let gap = Infinity
            let speed = Infinity
            for (const car of traffic) {
                if (car.lane !== lane || car.y >= y) continue
                const carGap = y - car.y - (length + CAR_LENGTH) / 2
                if (carGap < gap) {
                    gap = carGap
                    speed = car.speed
                }
            }
            if (includePlayer && playerLanes().has(lane) && playerY() < y) {
                const carGap = y - playerY() - (length + PLAYER_LENGTH) / 2
                if (carGap < gap) {
                    gap = carGap
                    speed = player.speed
                }
            }
            return { gap, speed }
        }

        const gapBehindPlayer = (lane: number): number => {
            let gap = Infinity
            for (const car of traffic) {
                if (car.lane !== lane || car.y <= playerY()) continue
                gap = Math.min(gap, car.y - playerY() - (PLAYER_LENGTH + CAR_LENGTH) / 2)
            }
            return gap
        }

        const spawnCar = () => {
            // never fill every lane near the top, so there's always a way through
            const blocked = new Set(traffic.filter(car => car.y < 2.5).map(car => car.lane))
            const openLanes = [...Array(LANES).keys()].filter(lane => !blocked.has(lane))
            if (openLanes.length <= 1) return

            const lane = openLanes[Math.floor(Math.random() * openLanes.length)]
            const desiredSpeed = random(4.5, 7.5)
            traffic.push({
                lane,
                y: -CAR_LENGTH,
                speed: desiredSpeed,
                desiredSpeed,
                color: TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)]
            })
        }

        const isHeld = (...keys: string[]): boolean => keys.some(key => heldKeys.has(key))

        const movePlayer = (dt: number) => {
            const lateralSpeed = (laneCenter(player.lane) - player.x) * 7
            player.x += lateralSpeed * dt
            player.tilt = Math.max(-0.25, Math.min(0.25, lateralSpeed * 0.035))
        }

        const steer = (direction: number) => {
            idleTimer = 0
            player.lane = Math.max(0, Math.min(LANES - 1, player.lane + direction))
        }

        const score = (): number => Math.floor(distance * METERS_PER_LANE)

        const saveBest = () => {
            if (score() <= best) return
            best = score()
            storeBest(best)
        }

        const crash = () => {
            saveBest()
            distance = 0
            crashTimer = CRASH_SECONDS
            player.speed = 2

            // clear some room to recover
            for (let i = traffic.length - 1; i >= 0; i--) {
                if (Math.abs(traffic[i].y - playerY()) < 2.5) traffic.splice(i, 1)
            }
        }

        const updateManual = (dt: number) => {
            idleTimer = heldKeys.size ? 0 : idleTimer + dt
            if (idleTimer > IDLE_SECONDS) {
                exitManual()
                return
            }

            // no scoring or crashing again until the last crash wears off
            if (crashTimer > 0) {
                crashTimer -= dt
                return
            }
            distance += player.speed * dt
            graceTimer -= dt
            if (graceTimer > 0) return

            // hitboxes are a little forgiving
            const hasHit = traffic.some(car =>
                Math.abs(laneCenter(car.lane) - player.x) < (CAR_WIDTH + PLAYER_WIDTH) / 2 * 0.85
                && Math.abs(car.y - playerY()) < (CAR_LENGTH + PLAYER_LENGTH) / 2 * 0.92
            )
            if (hasHit) crash()
        }

        const updatePlayer = (dt: number) => {
            if (isManual) {
                let targetSpeed = isHeld('ArrowUp', 'w') ? BOOST_SPEED
                    : isHeld('ArrowDown', 's') ? BRAKE_SPEED
                    : CRUISE_SPEED

                // the autopilot tailgates, so keep braking for a moment after handing over the wheel
                if (graceTimer > 0) {
                    const leader = findLeader(player.lane, playerY(), PLAYER_LENGTH, false)
                    if (leader.gap < 1.4) targetSpeed = Math.min(targetSpeed, leader.speed)
                    if (leader.gap < 0.25) player.speed = Math.min(player.speed, leader.speed)
                }
                player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 3)
                movePlayer(dt)
                return
            }

            const y = playerY()
            const leader = findLeader(player.lane, y, PLAYER_LENGTH, false)
            player.cooldown -= dt

            // boxed in: look for the adjacent lane with the most room
            if (leader.gap < LOOKAHEAD && player.cooldown <= 0) {
                let bestLane = player.lane
                let bestGap = leader.gap + 0.3
                for (const lane of [player.lane - 1, player.lane + 1]) {
                    if (lane < 0 || lane >= LANES) continue
                    const ahead = findLeader(lane, y, PLAYER_LENGTH, false).gap
                    if (ahead > bestGap && ahead > 0.9 && gapBehindPlayer(lane) > 0.4) {
                        bestLane = lane
                        bestGap = ahead
                    }
                }
                if (bestLane !== player.lane) {
                    player.lane = bestLane
                    player.cooldown = 0.45
                }
            }

            const current = findLeader(player.lane, y, PLAYER_LENGTH, false)
            const desiredSpeed = isBoosting ? BOOST_SPEED : CRUISE_SPEED
            const targetSpeed = current.gap < 1.4 ? Math.min(desiredSpeed, current.speed) : desiredSpeed
            player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 3)
            if (current.gap < 0.25) player.speed = Math.min(player.speed, current.speed)
            movePlayer(dt)
        }

        const updateTraffic = (dt: number) => {
            for (const car of traffic) {
                const leader = findLeader(car.lane, car.y, CAR_LENGTH, true)
                const targetSpeed = leader.gap < 1.2 ? Math.min(car.desiredSpeed, leader.speed) : car.desiredSpeed
                car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 3)
                if (leader.gap < 0.15) car.speed = Math.min(car.speed, leader.speed)
                car.y += (player.speed - car.speed) * dt
            }

            for (let i = traffic.length - 1; i >= 0; i--) {
                if (traffic[i].y > viewHeight + 2 || traffic[i].y < -5) traffic.splice(i, 1)
            }

            spawnTimer -= dt
            if (spawnTimer <= 0 && traffic.length < MAX_TRAFFIC) {
                spawnCar()
                spawnTimer = random(0.25, 0.7)
            }
        }

        const update = (dt: number) => {
            scroll = (scroll + player.speed * dt) % 1.5
            updatePlayer(dt)
            updateTraffic(dt)
            if (isManual) updateManual(dt)
        }

        const drawRoad = () => {
            ctx.fillStyle = '#2b2c3d'
            ctx.fillRect(0, 0, ROAD_WIDTH * unit, viewHeight * unit)

            ctx.fillStyle = '#25263a'
            ctx.fillRect(0, 0, SHOULDER * unit, viewHeight * unit)
            ctx.fillRect((ROAD_WIDTH - SHOULDER) * unit, 0, SHOULDER * unit, viewHeight * unit)

            ctx.fillStyle = 'rgba(255, 216, 102, 0.75)'
            ctx.fillRect(SHOULDER * unit - 2, 0, 3, viewHeight * unit)
            ctx.fillRect((ROAD_WIDTH - SHOULDER) * unit - 1, 0, 3, viewHeight * unit)

            ctx.fillStyle = 'rgba(233, 236, 239, 0.55)'
            for (let lane = 1; lane < LANES; lane++) {
                const x = (SHOULDER + lane) * unit - 1
                for (let y = scroll - 1.5; y < viewHeight; y += 1.5) {
                    ctx.fillRect(x, y * unit, 2, 0.6 * unit)
                }
            }
        }

        const drawBeams = (width: number, length: number, alpha: number) => {
            const beam = ctx.createLinearGradient(0, -length / 2, 0, -length * 1.6)
            beam.addColorStop(0, `rgba(255, 236, 158, ${alpha})`)
            beam.addColorStop(1, 'rgba(255, 236, 158, 0)')
            ctx.fillStyle = beam
            ctx.beginPath()
            ctx.moveTo(-width * 0.4, -length / 2)
            ctx.lineTo(width * 0.4, -length / 2)
            ctx.lineTo(width * 0.8, -length * 1.6)
            ctx.lineTo(-width * 0.8, -length * 1.6)
            ctx.fill()
        }

        const drawCar = (x: number, y: number, color: string) => {
            const width = CAR_WIDTH * unit
            const length = CAR_LENGTH * unit

            ctx.save()
            ctx.translate(x * unit, y * unit)
            drawBeams(width, length, 0.14)

            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
            ctx.shadowBlur = 8
            ctx.shadowOffsetY = 4
            ctx.fillStyle = color
            ctx.beginPath()
            ctx.roundRect(-width / 2, -length / 2, width, length, width * 0.3)
            ctx.fill()

            ctx.shadowColor = 'transparent'
            ctx.fillStyle = 'rgba(20, 22, 35, 0.8)'
            ctx.beginPath()
            ctx.roundRect(-width * 0.38, -length * 0.22, width * 0.76, length * 0.2, 3)
            ctx.roundRect(-width * 0.36, length * 0.16, width * 0.72, length * 0.14, 3)
            ctx.fill()

            ctx.shadowBlur = 8
            ctx.shadowColor = '#ffec9e'
            ctx.fillStyle = '#ffec9e'
            ctx.fillRect(-width * 0.42, -length / 2, width * 0.22, 3)
            ctx.fillRect(width * 0.2, -length / 2, width * 0.22, 3)

            ctx.shadowColor = '#ff4d4d'
            ctx.fillStyle = '#ff4d4d'
            ctx.fillRect(-width * 0.42, length / 2 - 3, width * 0.22, 3)
            ctx.fillRect(width * 0.2, length / 2 - 3, width * 0.22, 3)

            ctx.restore()
        }

        // top-down muscle car: flared fenders, racing stripes, ducktail spoiler
        const drawPlayer = () => {
            const paint = PLAYER_PAINTS[paintIndex]
            const width = PLAYER_WIDTH * unit
            const length = PLAYER_LENGTH * unit
            const w = width / 2
            const l = length / 2

            ctx.save()
            ctx.translate(player.x * unit, playerY() * unit)
            ctx.rotate(player.tilt)
            drawBeams(width, length, 0.28)

            // tires peeking out past the fenders
            ctx.fillStyle = '#111111'
            for (const wheelY of [-length * 0.29, length * 0.27]) {
                ctx.beginPath()
                ctx.roundRect(-w - width * 0.04, wheelY - length * 0.085, width * 1.08, length * 0.17, 3)
                ctx.fill()
            }

            const body = new Path2D()
            body.moveTo(0, -l)
            body.quadraticCurveTo(w * 0.85, -l, w * 0.92, -l + length * 0.1)
            body.quadraticCurveTo(w, -l + length * 0.2, w * 0.9, -length * 0.05)
            body.quadraticCurveTo(w * 0.86, length * 0.12, w, length * 0.28)
            body.quadraticCurveTo(w, l - length * 0.02, w * 0.8, l)
            body.lineTo(-w * 0.8, l)
            body.quadraticCurveTo(-w, l - length * 0.02, -w, length * 0.28)
            body.quadraticCurveTo(-w * 0.86, length * 0.12, -w * 0.9, -length * 0.05)
            body.quadraticCurveTo(-w, -l + length * 0.2, -w * 0.92, -l + length * 0.1)
            body.quadraticCurveTo(-w * 0.85, -l, 0, -l)

            ctx.shadowColor = paint.body
            ctx.shadowBlur = 26
            ctx.fillStyle = paint.body
            ctx.fill(body)
            ctx.shadowColor = 'transparent'

            // mirrors
            ctx.fillRect(-w - width * 0.07, -length * 0.1, width * 0.09, length * 0.045)
            ctx.fillRect(w - width * 0.02, -length * 0.1, width * 0.09, length * 0.045)

            ctx.save()
            ctx.clip(body)
            ctx.fillStyle = paint.stripe
            ctx.fillRect(-width * 0.17, -l, width * 0.1, length)
            ctx.fillRect(width * 0.07, -l, width * 0.1, length)
            ctx.restore()

            // windshield, rear glass, spoiler (opaque so the stripes don't show through)
            ctx.fillStyle = '#181a26'
            ctx.beginPath()
            ctx.roundRect(-width * 0.34, -length * 0.14, width * 0.68, length * 0.15, 4)
            ctx.roundRect(-width * 0.3, length * 0.13, width * 0.6, length * 0.11, 3)
            ctx.fill()
            ctx.fillStyle = '#151515'
            ctx.beginPath()
            ctx.roundRect(-width * 0.44, length * 0.4, width * 0.88, length * 0.05, 2)
            ctx.fill()

            ctx.shadowBlur = 10
            ctx.shadowColor = '#ffec9e'
            ctx.fillStyle = '#ffec9e'
            ctx.fillRect(-width * 0.36, -l + 1, width * 0.16, 3)
            ctx.fillRect(width * 0.2, -l + 1, width * 0.16, 3)

            ctx.shadowColor = '#ff4d4d'
            ctx.fillStyle = '#ff4d4d'
            ctx.fillRect(-width * 0.38, l - 4, width * 0.28, 3)
            ctx.fillRect(width * 0.1, l - 4, width * 0.28, 3)

            ctx.restore()
        }

        const drawLabel = (text: string, x: number, y: number, align: CanvasTextAlign, size: number = 13) => {
            ctx.font = `${size}px firacode, monospace`
            ctx.textAlign = align
            ctx.textBaseline = 'middle'
            const width = ctx.measureText(text).width + size * 1.4
            const height = size * 2
            const left = align === 'left' ? x : align === 'right' ? x - width : x - width / 2

            ctx.fillStyle = 'rgba(20, 22, 35, 0.8)'
            ctx.beginPath()
            ctx.roundRect(left, y - height / 2, width, height, 6)
            ctx.fill()
            ctx.fillStyle = '#e9ecef'
            ctx.textAlign = 'center'
            ctx.fillText(text, left + width / 2, y + 1)
        }

        const drawHud = () => {
            const width = ROAD_WIDTH * unit
            const height = viewHeight * unit
            if (!isManual) {
                drawLabel(hasFinePointer ? 'click to drive' : 'tap to drive', width / 2, height - 24, 'center')
                return
            }

            if (crashTimer > 0) {
                if (!reducedMotion) {
                    ctx.fillStyle = `rgba(255, 77, 77, ${crashTimer / CRASH_SECONDS * 0.45})`
                    ctx.fillRect(0, 0, width, height)
                }
                drawLabel('CRASH!', width / 2, height * 0.4, 'center', 26)
            }
            drawLabel(`${score()}m`, 12, 26, 'left')
            drawLabel(`best ${Math.max(best, score())}m`, width - 12, 26, 'right')
            drawLabel(hasFinePointer ? '← → steer  ↑ ↓ speed  esc' : 'tap a side or swipe', width / 2, height - 24, 'center', 11)
        }

        const draw = () => {
            drawRoad()
            for (const car of traffic) drawCar(laneCenter(car.lane), car.y, car.color)
            drawPlayer()
            drawHud()
        }

        const resize = () => {
            if (!canvas.clientWidth || !canvas.clientHeight) return
            const dpr = window.devicePixelRatio || 1
            canvas.width = canvas.clientWidth * dpr
            canvas.height = canvas.clientHeight * dpr
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
            unit = canvas.clientWidth / ROAD_WIDTH
            viewHeight = canvas.clientHeight / unit
            draw()
        }

        const loop = (time: number) => {
            const dt = Math.min((time - lastTime) / 1000, 0.05)
            lastTime = time
            // queued first, so an update that ends the drive can still cancel it
            frame = requestAnimationFrame(loop)
            update(dt)
            draw()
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

        const enterManual = () => {
            if (isManual) return
            isManual = true
            distance = 0
            crashTimer = 0
            graceTimer = GRACE_SECONDS
            idleTimer = 0
            start()
        }

        const exitManual = () => {
            if (!isManual) return
            saveBest()
            isManual = false
            heldKeys.clear()
            if (reducedMotion) {
                stop()
                draw()
            }
        }

        const resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(canvas)

        // fill the road with traffic before the first frame
        resize()
        for (let i = 0; i < 150; i++) update(1 / 30)
        draw()

        const visibilityObserver = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) {
                exitManual()
                stop()
            } else if (!reducedMotion) start()
        })
        visibilityObserver.observe(canvas)

        // hovering with a mouse boosts the autopilot
        const boostFor = (ms: number) => {
            isBoosting = true
            clearTimeout(boostTimeout)
            if (ms) boostTimeout = window.setTimeout(() => { isBoosting = false }, ms)
        }
        const boost = (event: PointerEvent) => {
            if (event.pointerType === 'mouse') boostFor(0)
        }
        const unboost = (event: PointerEvent) => {
            if (event.pointerType === 'mouse') boostFor(300)
        }

        // a click takes the wheel and repaints the car, then taps steer toward the side they land on
        const handleClick = (event: MouseEvent) => {
            if (hasSwiped) {
                hasSwiped = false
                return
            }
            if (isManual && !hasFinePointer) {
                const x = (event.clientX - canvas.getBoundingClientRect().left) / unit
                steer(x < player.x ? -1 : 1)
                return
            }
            paintIndex = (paintIndex + 1) % PLAYER_PAINTS.length
            enterManual()
        }

        const startSwipe = (event: PointerEvent) => {
            swipeStart = event.pointerType === 'mouse' ? null : event.clientX
            hasSwiped = false
        }
        const endSwipe = (event: PointerEvent) => {
            const moved = swipeStart === null ? 0 : event.clientX - swipeStart
            swipeStart = null
            if (!isManual || Math.abs(moved) < SWIPE_PX) return
            hasSwiped = true
            steer(Math.sign(moved))
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return
            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key

            if (!isManual) {
                if (event.repeat || (key !== 'Enter' && key !== ' ')) return
                event.preventDefault()
                enterManual()
                return
            }
            if (key === 'Escape') {
                exitManual()
                return
            }
            // space would scroll the road out from under the driver
            if (key === ' ') event.preventDefault()
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(key)) return

            event.preventDefault()
            heldKeys.add(key)
            if (event.repeat) return
            if (key === 'ArrowLeft' || key === 'a') steer(-1)
            if (key === 'ArrowRight' || key === 'd') steer(1)
        }
        const handleKeyUp = (event: KeyboardEvent) => {
            heldKeys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key)
        }

        const handleDrive = () => {
            canvas.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
            canvas.focus({ preventScroll: true })
            enterManual()
        }

        canvas.addEventListener('pointerenter', boost)
        canvas.addEventListener('pointerleave', unboost)
        canvas.addEventListener('pointerdown', startSwipe)
        canvas.addEventListener('pointerup', endSwipe)
        canvas.addEventListener('click', handleClick)
        canvas.addEventListener('keydown', handleKeyDown)
        canvas.addEventListener('keyup', handleKeyUp)
        canvas.addEventListener('blur', exitManual)
        window.addEventListener(DRIVE_EVENT, handleDrive)

        return () => {
            stop()
            clearTimeout(boostTimeout)
            resizeObserver.disconnect()
            visibilityObserver.disconnect()
            canvas.removeEventListener('pointerenter', boost)
            canvas.removeEventListener('pointerleave', unboost)
            canvas.removeEventListener('pointerdown', startSwipe)
            canvas.removeEventListener('pointerup', endSwipe)
            canvas.removeEventListener('click', handleClick)
            canvas.removeEventListener('keydown', handleKeyDown)
            canvas.removeEventListener('keyup', handleKeyUp)
            canvas.removeEventListener('blur', exitManual)
            window.removeEventListener(DRIVE_EVENT, handleDrive)
        }
    }, [])

    return (
        <div className={styles.container}>
            <canvas
                ref={canvasRef}
                className={styles.highway}
                role="application"
                aria-label="Top-down highway driving game. Press Enter to drive, arrow keys to steer and change speed, Escape to stop."
                tabIndex={0}
            />
        </div>
    )
}
