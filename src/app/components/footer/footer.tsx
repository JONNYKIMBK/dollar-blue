import { DASHBOARD_MAX_WIDTH } from "@/lib/layout";
import { AUTHOR_NAME, AUTHOR_URLS, DATA_SOURCES } from "@/lib/site";
import styles from "./footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer} style={{ maxWidth: DASHBOARD_MAX_WIDTH }}>
      <div className={styles.inner}>
        <div className={styles.primaryRow}>
          <div className={styles.authorGroup}>
            <span>
              Hecho por{" "}
              <a
                href={AUTHOR_URLS.portfolio}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
              >
                {AUTHOR_NAME}
              </a>
            </span>
            <span aria-hidden="true" className={styles.separator}>
              ·
            </span>
            <a
              href={AUTHOR_URLS.github}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.link}
            >
              Código en GitHub
            </a>
          </div>

          <div className={styles.sourcesGroup}>
            <span className={styles.sourcesLabel}>Fuentes:</span>
            <ul className={styles.sourcesList}>
              {DATA_SOURCES.map((source, index) => (
                <li key={source.name} className={styles.sourceItem}>
                  <a
                    href={source.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.link}
                  >
                    {source.name}
                  </a>
                  {index < DATA_SOURCES.length - 1 ? (
                    <span aria-hidden="true" className={styles.separator}>
                      ·
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className={styles.disclaimer}>Cotizaciones a título informativo.</p>
      </div>
    </footer>
  );
}
