import styles from './ProjectCard.module.sass'
import { useRef } from 'react'
import { usePreviewActive } from '@hooks/usePreviewActive'
import { useTilt } from '@hooks/useTilt'
import Icons from '@icons/Icons'
import Images from '@images/Images'
import Screen from '@components/Screen/Screen'

interface ProjectCardProps {
    imageSource: string
    previewSource?: string
    technology: Array<string>
    title: string
    description: string
    sourceUrl?: string
    downloadUrl?: string
    liveUrl?: string
    appStoreUrl?: string
}

export default function ProjectCard({
    imageSource,
    previewSource,
    title,
    technology,
    description,
    sourceUrl,
    downloadUrl,
    liveUrl,
    appStoreUrl
}: ProjectCardProps) {
    const cardRef = useRef<HTMLDivElement>(null)
    const isActive = usePreviewActive(cardRef)
    useTilt(cardRef)

    const getImgAltFromFilename = (): string => {
        const imageName = imageSource.substring(imageSource.lastIndexOf('/') + 1, imageSource.lastIndexOf('.webp'))
        return imageName.replace('-ss', ' screenshot')
    }

    const renderTechnologyIcons = () => {
        return technology.map(icon => {
            const SvgIcon = Icons[icon]
            if (!SvgIcon) {
                console.warn(`ProjectCard: no icon registered for "${icon}"`)
                return null
            }
            return <SvgIcon key={icon} />
        })
    }

    const renderButtons = () => {
        return (
            <>
                {sourceUrl && <a href={sourceUrl} role="button" target="_blank"><Icons.GitHubLight /> Source</a>}
                {downloadUrl && <a href={downloadUrl} role="button" target="_blank"><Icons.Download /> Download</a>}
                {liveUrl && <a href={liveUrl} role="button" target="_blank"><Icons.MacDesktop /> Live</a>}
                {appStoreUrl && (
                    <a href={appStoreUrl} className={styles.appStoreBadge} target="_blank">
                        <img src={Images.AppStoreBadge} alt="Download on the App Store" width={120} height={40} />
                    </a>
                )}
            </>
        )
    }

    return (
        <div ref={cardRef} className={styles.card}>
            <Screen
                imageSource={imageSource}
                previewSource={previewSource}
                alt={getImgAltFromFilename()}
                isActive={isActive}
            />
            <div className={styles.cardContent}>
                <div className={styles.cardIcons}>{renderTechnologyIcons()}</div>
                <h3 className={styles.cardTitle}>{title}</h3>
                <p className={styles.cardBody}>{description}</p>
                <div className={styles.cardButtons}>{renderButtons()} </div>
            </div>
        </div>
    )
}
