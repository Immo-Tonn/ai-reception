import styles from "./MeshBackground.module.css";

/** The first screen's gradient. The parent needs `position: relative`; content above needs a z-index. */
export function MeshBackground({ fixed = false }: { fixed?: boolean }) {
  return (
    <div className={fixed ? `${styles.mesh} ${styles.fixed}` : styles.mesh} aria-hidden="true">
      <div className={styles.meshLayerC} />
    </div>
  );
}
