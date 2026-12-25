/** The mark: a glass phone crossed by slanted strata of ledger. `size` is its height in pixels. */
export function Mark({ size = 26 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-mark.png" alt="" height={size} width={Math.round(size * 0.571)} style={{ height: size, width: 'auto', display: 'block' }} />;
}
