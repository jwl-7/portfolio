import prefersReducedMotion from '@utils/prefersReducedMotion'

const COLORS = ['#ff6188', '#ffd866', '#a9dc76', '#ab9df2', '#fc9867', '#82bfff']

// throws a handful of particles out from a point in the viewport, then cleans them up
export default function burst(x: number, y: number, count: number = 18) {
    if (prefersReducedMotion()) return

    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4
        const distance = 40 + Math.random() * 70
        const size = 3 + Math.random() * 4
        const dx = Math.cos(angle) * distance
        const dy = Math.sin(angle) * distance

        const particle = document.createElement('span')
        particle.setAttribute('aria-hidden', 'true')
        Object.assign(particle.style, {
            background: COLORS[i % COLORS.length],
            borderRadius: '50%',
            height: `${size}px`,
            left: `${x - size / 2}px`,
            pointerEvents: 'none',
            position: 'fixed',
            top: `${y - size / 2}px`,
            width: `${size}px`,
            zIndex: '998'
        })
        document.body.appendChild(particle)

        particle.animate([
            { transform: 'translate(0, 0) scale(1)', opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 0.9, offset: 0.6 },
            { transform: `translate(${dx * 1.1}px, ${dy * 1.1 + 24}px) scale(0)`, opacity: 0 }
        ], {
            duration: 600 + Math.random() * 400,
            easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)',
            fill: 'forwards'
        }).onfinish = () => particle.remove()
    }
}
