export default function Orb({ size = 96 }: { size?: number }) {
  return <div className="orb shrink-0" style={{ width: size, height: size }} aria-hidden />;
}
