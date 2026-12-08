import styles from './Footer.module.scss';

// v7 footer (reviews/ui-design.md §3): email · LinkedIn · GitHub, centred, muted.
export const Footer = () => {
    return (
        <footer className={styles.footer}>
            <a href="mailto:anatolii@tsi-ko.com">Email</a>
            {' · '}
            <a href="https://www.linkedin.com/in/anatolytsi/" rel="noopener noreferrer">LinkedIn</a>
            {' · '}
            <a href="https://github.com/anatolytsi/" rel="noopener noreferrer">GitHub</a>
        </footer>
    )
}
