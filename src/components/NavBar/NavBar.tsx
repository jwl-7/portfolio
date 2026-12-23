import styles from './NavBar.module.sass'

import { MouseEvent, useEffect, useLayoutEffect, useState, useRef } from 'react'
import { useMediaQuery } from 'react-responsive'
import { useActiveSection } from '@/hooks/useActiveSection'
import { useClickOutside } from '@/hooks/useClickOutside'

import AnimateHeight from 'react-animate-height'
import Brand from '@components/Brand/Brand'
import ThemeToggle from '@components/ThemeToggle/ThemeToggle'

import clsx from '@/utils/clsx'
import getNavBarHeight from '@/utils/getNavBarHeight'
import scrollTo from '@/utils/scrollTo'

const SECTIONS = ['home', 'about', 'projects', 'resume', 'contact']

export default function NavBar() {
    const ref = useRef<HTMLElement | null>(null)
    const [isCollapsed, setIsCollapsed] = useState(true)
    const [isScrolled, setIsScrolled] = useState(false)
    const desktopLinksRef = useRef<HTMLDivElement>(null)
    const activeSection = useActiveSection(SECTIONS)

    useLayoutEffect(() => {
        if (!ref.current) return

        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const height = entry.borderBoxSize[0].blockSize
                document.documentElement.style.setProperty('--navbar-height', `${height}px`)
            }
        })

        observer.observe(ref.current)
        return () => observer.disconnect()
    }, [])

    // slides the underline to the active link, and keeps it there as fonts load or the nav resizes
    useLayoutEffect(() => {
        const links = desktopLinksRef.current
        const activeLink = links?.querySelector<HTMLElement>(`[href='#${activeSection}']`)
        if (!links || !activeLink) return

        const observer = new ResizeObserver(() => {
            links.style.setProperty('--active-x', `${activeLink.offsetLeft}px`)
            links.style.setProperty('--active-y', `${activeLink.offsetTop + activeLink.offsetHeight - 2}px`)
            links.style.setProperty('--active-width', `${activeLink.offsetWidth}px`)
        })

        observer.observe(links)
        return () => observer.disconnect()
    }, [activeSection])

    useEffect(() => {
        if (!ref.current) return

        const handleScroll = () => {
            const offset = window.scrollY > 20
            setIsScrolled(prev => (prev !== offset ? offset : prev))
        }

        window.addEventListener('scroll', handleScroll, { passive: true })
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    const classes = clsx(styles.navbar, isScrolled && styles.shadow)
    const mobileNavBarHeight = isCollapsed ? 0 : 'auto'

    const collapseMobileNavBar = () => {
        if(!isCollapsed) setIsCollapsed(true)
    }

    const handleMediaQueryChange = (matches: boolean) => {
        if (!matches && !isCollapsed) setIsCollapsed(true)
    }

    useMediaQuery({ maxWidth: 768 }, undefined, handleMediaQueryChange)

    const handleHamburgerClick = () => setIsCollapsed(!isCollapsed)
    const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault()
        const href = event.currentTarget.getAttribute('href')
        if (!href) return
        const navBarHeight = getNavBarHeight()
        const scrollOffset = href === '#home' ? navBarHeight : navBarHeight - 2
        scrollTo(href, scrollOffset)
        window.history.replaceState({}, '', href)
        collapseMobileNavBar()
    }

    useClickOutside(ref, collapseMobileNavBar)

    const renderHamburgerButton = () => {
        const spanClasses = clsx(
            styles.hamburgerIcon,
            isCollapsed && styles.collapsed
        )

        return (
            <div className={styles.hamburger} onClick={handleHamburgerClick}>
                <span className={clsx(spanClasses, styles.hamburgerTop)} />
                <span className={clsx(spanClasses, styles.hamburgerMiddle)} />
                <span className={clsx(spanClasses, styles.hamburgerBottom)} />
            </div>
        )
    }

    const renderNavLinks = () => {
        return SECTIONS.map(section => (
            <a
                key={section}
                href={`#${section}`}
                className={clsx(styles.link, section === activeSection && styles.active)}
                aria-current={section === activeSection ? 'location' : undefined}
                onClick={handleLinkClick}
            >
                {section[0].toUpperCase() + section.slice(1)}
            </a>
        ))
    }

    return (
        <nav ref={ref} className={classes}>
            <div className={styles.desktop}>
                <Brand />
                <div ref={desktopLinksRef} className={styles.desktopLinks}>
                    {renderNavLinks()}
                    <span className={styles.indicator} />
                </div>
                <div className={styles.themeToggle}>
                    <ThemeToggle />
                </div>
                {renderHamburgerButton()}
            </div>
            <AnimateHeight
                animateOpacity
                height={mobileNavBarHeight}
                duration={300}
            >
                <div className={styles.mobile}>
                    {renderNavLinks()}
                </div>
            </AnimateHeight>
        </nav>
    )
}
