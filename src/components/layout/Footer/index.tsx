import { Icon } from "@/components/common/Icon";
import styles from './Footer.module.scss';

import { faEnvelope } from "@/components/common/icons";
import { faGithub, faLinkedinIn, faTelegram } from "@/components/common/icons";

export const Footer = () => {
    return (
        <footer className={styles.footer}>
            <div className={styles.container}>
                <div className={styles.links}>
                    <a className={styles.link} href='https://github.com/anatolytsi/' target='_blank' aria-label='GitHub'>
                        <Icon icon={faGithub} size='lg' />
                    </a>
                    <span className={styles.divider}>/</span>
                    <a className={styles.link} href='https://linkedin.com/in/anatolytsi/' target='_blank' aria-label='LinkedIn'>
                        <Icon icon={faLinkedinIn} size='lg' />
                    </a>
                    <span className={styles.divider}>/</span>
                    <a className={styles.link} href='tg://resolve?domain=snip1337' target='_blank' aria-label='Telegram'>
                        <Icon icon={faTelegram} size='lg' />
                    </a>
                    <span className={styles.divider}>/</span>
                    <a className={styles.link} href='mailto:anatolii@tsi-ko.com' target='_blank' aria-label='Email'>
                        <Icon icon={faEnvelope} size='lg' />
                    </a>
                </div>
                <p>
                    Copyright &copy; {new Date().getFullYear()} 
                    <a href="https://www.linkedin.com/in/anatolytsi/"
                       target="_blank">
                        Anatolii Tsirkunenko
                    </a>
                </p>
            </div>
        </footer>
    )
}
