import styles from './Screen.module.sass'
import { useEffect, useRef, useState } from 'react'
import clsx from '@utils/clsx'

interface ScreenProps {
    imageSource: string
    alt: string
    previewSource?: string
    isActive?: boolean
}

export default function Screen({ imageSource, alt, previewSource, isActive = false }: ScreenProps) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const [isPlaying, setIsPlaying] = useState(false)

    useEffect(() => {
        const video = videoRef.current
        if (!video) return

        if (isActive) {
            // rejects when the pointer leaves before the clip loads, the screenshot just stays up
            video.play().catch(() => {})
        } else {
            video.pause()
            setIsPlaying(false)
        }
    }, [isActive])

    return (
        <div className={styles.device}>
            <div className={styles.frame}>
                <div className={clsx(styles.display, isActive && styles.active)}>
                    <img className={clsx(styles.screen, !previewSource && styles.pan)} src={imageSource} alt={alt} />
                    {previewSource && (
                        <video
                            ref={videoRef}
                            className={clsx(styles.screen, styles.preview, isPlaying && styles.playing)}
                            src={previewSource}
                            onPlaying={() => setIsPlaying(true)}
                            preload="none"
                            aria-hidden="true"
                            tabIndex={-1}
                            loop
                            muted
                            playsInline
                        />
                    )}
                </div>
            </div>
        </div>
    )
}
