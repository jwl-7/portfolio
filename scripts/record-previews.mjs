// Records short hover-preview clips of the live web projects into src/previews.
//
//   npm install --no-save playwright-core
//   node scripts/record-previews.mjs [name...]
//
// Drives the installed Edge (or set BROWSER=chrome) and needs ffmpeg on the PATH (or set FFMPEG).
// Register new clips in src/previews/Previews.tsx, then point a project's previewSource at them.

import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
const FPS = 24
const SECONDS = 6
const VIEWPORT = { width: 1280, height: 800 }

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// setup runs off camera, play runs while the clip records
const SCENES = {
    'fruit-slots': {
        play: async page => {
            for (let i = 0; i < 3; i++) {
                await page.mouse.click(912, 245)
                await wait(2100)
            }
        }
    },
    'synthos': {
        // the search box ignores input until its model has loaded
        setup: async page => {
            const search = page.getByPlaceholder('Search')
            for (let i = 0; i < 40 && !await search.inputValue(); i++) {
                await search.fill('a', { timeout: 1000 }).catch(() => {})
                await wait(500)
            }
            await search.fill('')
            await wait(500)
        },
        play: async page => {
            await page.getByPlaceholder('Search').pressSequentially('growl bass', { delay: 100 })
            await page.keyboard.press('Enter')
        }
    },
    'wubble-words': {
        play: async page => {
            for (const key of 'wubblewubble') {
                await page.keyboard.press(key)
                await wait(450)
            }
        }
    },
    'nade.space': {
        setup: async page => {
            await page.mouse.click(410, 320)
            await wait(2500)
        },
        play: async page => {
            await wait(700)
            await page.locator('#nade-select').selectOption('flashes')
            await wait(1200)
            await page.locator('#nade-select').selectOption('fires')
            await wait(1200)
            await page.locator('#toggle-callouts').click()
            await wait(1200)
            await page.locator('#nade-select').selectOption('smokes')
        }
    },
    'leetcode-cheatsheet': {
        play: async page => {
            await page.getByRole('button', { name: 'Array', exact: true }).click()
            await wait(800)
            await page.getByText('sliding window').first().click({ timeout: 3000 })
            await wait(1800)
            await page.getByRole('button', { name: 'Linked List', exact: true }).click()
            await wait(800)
            await page.getByText('reverse linked list').first().click({ timeout: 3000 })
        }
    },
    'emmylua-semantic-search': {
        play: async page => {
            await page.getByPlaceholder('Search').pressSequentially('get car speed', { delay: 90 })
            await page.keyboard.press('Enter')
        }
    }
}

async function record(browser, name) {
    const page = await browser.newPage({ viewport: VIEWPORT })
    await page.goto(`https://jwl-7.github.io/${name}/`, { waitUntil: 'load' })
    await wait(4000)
    await SCENES[name].setup?.(page)

    const session = await page.context().newCDPSession(page)
    let latest = null
    session.on('Page.screencastFrame', ({ data, sessionId }) => {
        latest = Buffer.from(data, 'base64')
        session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    })
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 90 })
    while (!latest) await wait(20)

    const file = `src/previews/${name.replace('.', '')}.webm`
    const ffmpeg = spawn(FFMPEG, [
        '-loglevel', 'error', '-y',
        '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0',
        '-vf', 'scale=640:400', '-c:v', 'libvpx-vp9', '-b:v', '900k', '-crf', '30', '-deadline', 'good', '-cpu-used', '4', '-an', file
    ], { stdio: ['pipe', 'inherit', 'inherit'] })
    const finished = new Promise((resolve, reject) => {
        ffmpeg.on('error', reject)
        ffmpeg.on('close', code => code ? reject(new Error(`ffmpeg exited with ${code}`)) : resolve())
    })

    // the screencast only sends frames on change, so sample the latest one at a steady rate
    const scene = SCENES[name].play(page).catch(error => console.warn(`${name}: scene stopped early:`, error.message))
    const start = performance.now()
    for (let i = 0; i < FPS * SECONDS; i++) {
        await wait(Math.max(0, start + i * 1000 / FPS - performance.now()))
        ffmpeg.stdin.write(latest)
    }
    ffmpeg.stdin.end()

    await Promise.all([finished, scene])
    await page.close()
    console.log(`recorded ${file}`)
}

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCENES)
const unknown = names.filter(name => !SCENES[name])
if (unknown.length) throw new Error(`no scene for: ${unknown.join(', ')}`)

const browser = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge' })
try {
    // one at a time, so clips don't fight over the cpu and stutter
    for (const name of names) await record(browser, name)
} finally {
    await browser.close()
}
