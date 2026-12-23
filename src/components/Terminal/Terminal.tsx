import styles from './Terminal.module.sass'
import { FormEvent, KeyboardEvent, MouseEvent, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import clsx from '@utils/clsx'
import prefersReducedMotion from '@utils/prefersReducedMotion'
import Skateboard from '@icons/Skateboard'
import { completeCommand, renderNowList, runCommand } from './commands'

interface HistoryEntry {
    id: number
    command: string
    output: ReactNode
}

const LINES: { input: string, output: ReactNode }[] = [
    { input: 'Name', output: 'Jonathan Lusk' },
    { input: 'Current Location', output: 'Chattanooga, TN' },
    { input: 'Status', output: 'Open to Work' },
    { input: 'Currently Building', output: renderNowList() },
    { input: 'Personal Interests', output: 'Building fun stuff, sim racing, music festivals, dubstep, skiing' }
]

const TICK_MS = 45
const START_DELAY_TICKS = 12
const PAUSE_TICKS = 6

// each line types its input, pauses, reveals its output, then pauses again
const lineTicks = (input: string): number => input.length + PAUSE_TICKS * 2
const TOTAL_TICKS = LINES.reduce((sum, line) => sum + lineTicks(line.input), 0)

export default function Terminal() {
    const terminalRef = useRef<HTMLDivElement>(null)
    const [tick, setTick] = useState(-START_DELAY_TICKS)
    const [started, setStarted] = useState(false)

    const bodyRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const nextId = useRef(0)
    const [input, setInput] = useState('')
    const [history, setHistory] = useState<HistoryEntry[]>([])
    const [commands, setCommands] = useState<string[]>([])
    const [recallIndex, setRecallIndex] = useState(0)
    const [isCleared, setIsCleared] = useState(false)

    useEffect(() => {
        if (prefersReducedMotion()) {
            setTick(TOTAL_TICKS)
            return
        }

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            setStarted(true)
            observer.disconnect()
        }, { threshold: 0.5 })

        if (terminalRef.current) observer.observe(terminalRef.current)
        return () => observer.disconnect()
    }, [])

    const isDone = tick >= TOTAL_TICKS

    useEffect(() => {
        if (!started || isDone) return

        const interval = setInterval(() => setTick(prev => prev + 1), TICK_MS)
        return () => clearInterval(interval)
    }, [started, isDone])

    // keep the latest output in view
    useLayoutEffect(() => {
        const body = bodyRef.current
        if (body && history.length) body.scrollTop = body.scrollHeight
    }, [history])

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        const command = input.trim()
        if (!command) return

        // lock the height so output scrolls inside instead of stretching the page
        const body = bodyRef.current
        if (body) body.style.height = `${body.offsetHeight}px`

        setInput('')
        setCommands([...commands, command])
        setRecallIndex(commands.length + 1)

        if (command.toLowerCase() === 'clear') {
            setHistory([])
            setIsCleared(true)
            return
        }
        const output = runCommand(command)
        setHistory(prev => [...prev, { id: nextId.current++, command, output }])
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Tab' && !event.shiftKey) {
            // let tab leave the terminal when there's nothing to complete
            const completed = completeCommand(input)
            if (completed === input) return
            event.preventDefault()
            setInput(completed)
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            const step = event.key === 'ArrowUp' ? -1 : 1
            const index = Math.max(0, Math.min(commands.length, recallIndex + step))
            setRecallIndex(index)
            setInput(commands[index] ?? '')
        }
    }

    // clicking anywhere focuses the prompt, unless it's a link or a text selection
    const handleClick = (event: MouseEvent) => {
        if ((event.target as Element).closest('a') || window.getSelection()?.toString()) return
        inputRef.current?.focus({ preventScroll: true })
    }

    const cursor = <span className={styles.cursor}>▋</span>

    // untyped text stays in the layout (hidden) so the terminal doesn't resize while typing
    const renderLines = () => {
        let remaining = tick
        return LINES.map(({ input, output }) => {
            const typed = Math.max(0, Math.min(remaining, input.length))
            const isTyping = remaining >= 0 && remaining < lineTicks(input) && !isDone
            const showOutput = remaining >= input.length + PAUSE_TICKS
            remaining -= lineTicks(input)

            return (
                <div key={input} className={styles.section}>
                    <span className={styles.inputText}>
                        &gt; {input.slice(0, typed)}
                        {isTyping && cursor}
                        <span className={styles.hidden}>{input.slice(typed)}</span>
                    </span>
                    <div className={clsx(styles.outputText, !showOutput && styles.hidden)}>
                        {output}
                    </div>
                </div>
            )
        })
    }

    const renderPrompt = () => {
        return (
            <form className={styles.prompt} onSubmit={handleSubmit}>
                <span className={styles.inputText}>&gt;</span>
                <span className={styles.idleCursor}>{cursor}</span>
                <input
                    ref={inputRef}
                    className={styles.input}
                    value={input}
                    onChange={event => setInput(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="try help"
                    aria-label="Terminal command"
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    enterKeyHint="go"
                    spellCheck={false}
                />
            </form>
        )
    }

    return (
        <div ref={terminalRef} className={styles.terminal} onClick={handleClick}>
            <div className={styles.topBar}>
                <svg height="14" width="54" viewBox="0 0 54 14">
                    <g fill="none" fillRule="evenodd" transform="translate(1 1)">
                        <circle cx="6" cy="6" r="6" fill="#FF5F56" stroke="#E0443E" strokeWidth=".5"></circle>
                        <circle cx="26" cy="6" r="6" fill="#FFBD2E" stroke="#DEA123" strokeWidth=".5"></circle>
                        <circle cx="46" cy="6" r="6" fill="#27C93F" stroke="#1AAB29" strokeWidth=".5"></circle>
                    </g>
                </svg>
            </div>
            <div ref={bodyRef} className={styles.body}>
                {!isCleared && (
                    <>
                        <div className={styles.section}>
                            <span className={styles.header}>whoami <span className={styles.skateboard} aria-hidden="true"><Skateboard /></span></span>
                        </div>

                        {renderLines()}
                    </>
                )}

                <div aria-live="polite">
                    {history.map(({ id, command, output }) => (
                        <div key={id} className={styles.section}>
                            <span className={styles.inputText}>&gt; {command}</span>
                            <div className={styles.outputText}>{output}</div>
                        </div>
                    ))}
                </div>

                {isDone ? renderPrompt() : (
                    <div>
                        <span className={styles.inputText}>&gt; </span>
                        {tick < 0 && cursor}
                    </div>
                )}
            </div>
        </div>
    )
}
