import styles from "./MeshBackground.module.css";

/** The first screen's gradient. The parent needs `position: relative`; content above needs a z-index. */
export function MeshBackground({ fixed = false }: { fixed?: boolean }) {
  return (
    <div className={fixed ? `${styles.mesh} ${styles.fixed}` : styles.mesh} aria-hidden="true">
      <div className={styles.meshLayerC} />
    </div>
  );
}

/**
 * The same colours behind the screens people work in: they stay in place, do not move, and lie behind
 * everything. The parent needs `isolation: isolate`.
 */
export function WorkBackground() {
  return (
    <div className={styles.behind} aria-hidden="true">
      <div className={`${styles.mesh} ${styles.still}`}>
        <div className={styles.meshLayerC} />
      </div>
    </div>
  );
}
