import styles from './Terminal.module.sass'
import { ReactNode } from 'react'
import { DRIVE_EVENT } from '@components/Highway/Highway'
import ProjectList, { Project } from '@components/Projects/ProjectList'
import Skateboard from '@icons/Skateboard'
import clsx from '@utils/clsx'
import getNavBarHeight from '@utils/getNavBarHeight'
import scrollTo from '@utils/scrollTo'
import NowList from './nowlist'

interface Command {
    description?: string
    run: (args: string[]) => ReactNode
}

const slugify = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const projectUrl = (project: Project): string | undefined => project.liveUrl ?? project.appStoreUrl ?? project.downloadUrl ?? project.sourceUrl

const PROJECT_SLUGS = ProjectList.map(project => slugify(project.title))

export const renderNowList = () => {
    return (
        <ul className={styles.nowList}>
            {NowList.map(item => (
                <li key={item.title} title={`${item.status} · ${item.description}`}>
                    <span className={clsx(styles.dot, styles[item.status])} />
                    {item.url ? <a href={item.url} target="_blank">{item.title}</a> : item.title}
                    {item.tag && <span className={styles.tag}>{item.tag}</span>}
                </li>
            ))}
        </ul>
    )
}

const renderHelp = () => {
    return (
        <dl className={styles.help}>
            {Object.entries(COMMANDS).map(([name, { description }]) => description && (
                <div key={name}>
                    <dt>{name}</dt>
                    <dd>{description}</dd>
                </div>
            ))}
        </dl>
    )
}

const renderProjects = () => {
    return (
        <ul className={styles.projectList}>
            {ProjectList.map(project => (
                <li key={project.title}>
                    <a href={projectUrl(project)} title={project.description} target="_blank">{slugify(project.title)}</a>
                </li>
            ))}
        </ul>
    )
}

const openProject = ([query]: string[]) => {
    if (!query) return 'usage: open <project>, try ls to see them all'

    const name = slugify(query)
    const matches = [
        PROJECT_SLUGS.indexOf(name),
        PROJECT_SLUGS.findIndex(slug => slug.startsWith(name)),
        PROJECT_SLUGS.findIndex(slug => slug.includes(name))
    ]
    const project = name ? ProjectList[matches.find(index => index >= 0) ?? -1] : undefined
    const url = project && projectUrl(project)
    if (!url) return `open: ${query}: no such project`

    window.open(url, '_blank', 'noopener')
    return `opening ${project.title}...`
}

const COMMANDS: Record<string, Command> = {
    help: { description: 'show this list', run: renderHelp },
    ls: { description: 'list my projects', run: renderProjects },
    open: { description: 'open a project', run: openProject },
    now: { description: 'what I\'m building', run: renderNowList },
    drive: {
        description: 'take the wheel',
        run: () => {
            window.dispatchEvent(new Event(DRIVE_EVENT))
            return window.matchMedia('(hover: hover) and (pointer: fine)').matches
                ? 'you\'re driving! arrow keys to steer, esc to stop'
                : 'you\'re driving! tap a side or swipe to steer'
        }
    },
    skate: {
        description: 'do a kickflip',
        run: () => <span className={styles.skateRun}><Skateboard /></span>
    },
    theme: {
        description: 'toggle light/dark',
        run: () => {
            document.getElementById('theme-switch')?.click()
            return 'theme switched'
        }
    },
    contact: {
        description: 'get in touch',
        run: () => {
            scrollTo('#contact', getNavBarHeight() - 2)
            return 'talk soon!'
        }
    },
    // the terminal handles clearing itself
    clear: { description: 'clear the screen', run: () => null },

    // undocumented
    whoami: { run: () => 'a guest, but a welcome one' },
    sudo: { run: () => 'guest is not in the sudoers file. This incident will be reported.' },
    rm: { run: () => 'nice try.' }
}

export function runCommand(input: string): ReactNode {
    const [name, ...args] = input.trim().split(/\s+/)
    const key = name.toLowerCase()
    if (!Object.hasOwn(COMMANDS, key)) return `${name}: command not found, try help`
    return COMMANDS[key].run(args)
}

// completes a command name, or a project name after "open", as far as it's unambiguous
export function completeCommand(input: string): string {
    const isProject = /^open\s+/i.test(input)
    const prefix = isProject ? 'open ' : ''
    const partial = (isProject ? input.replace(/^open\s+/i, '') : input).toLowerCase()
    const candidates = isProject
        ? PROJECT_SLUGS
        : Object.keys(COMMANDS).filter(name => COMMANDS[name].description)

    const matches = candidates.filter(candidate => candidate.startsWith(partial))
    if (!partial || !matches.length) return input

    let common = matches[0]
    while (!matches.every(match => match.startsWith(common))) common = common.slice(0, -1)
    return prefix + common + (common === 'open' ? ' ' : '')
}
