import { heroArt } from '../assets';
import { InsetArt, type Inset } from './InsetArt';

// Thứ tự lớp và ràng buộc lấy từ "Chiến hạm hoạt hình · Sóng nước và ánh sáng"
const LAYERS: Array<{ key: keyof (typeof heroArt)['home']; outer: Inset; inner: Inset }> = [
  { key: 'air', outer: [6.52, 7.1, 13.39, 8.71], inner: [0, -0.19, 0, -0.19] },
  { key: 'waves', outer: [69.51, 7.1, 3.9, 7.81], inner: [-2.29, 0, -1.38, -0.24] },
  { key: 'hull', outer: [51.33, 12.9, 13.76, 14.68], inner: [-1.05, -0.33, -1.05, -0.33] },
  { key: 'deck', outer: [47.62, 16.45, 28.87, 19.52], inner: [-1.04, -0.31, 0, -0.31] },
  { key: 'bridge', outer: [17.07, 25.48, 40.19, 40.97], inner: [-0.86, -0.67, -0.8, -0.67] },
  { key: 'smoke', outer: [4.2, 10.65, 26.1, 8.39], inner: [0, -0.22, -0.38, -0.22] },
];

export function HeroShip({ variant, width, height, className }: { variant: keyof typeof heroArt; width: number; height: number; className?: string }) {
  const art = heroArt[variant];
  return (
    <div className={`hero-ship ${className ?? ''}`} style={{ width, height }} role="img" aria-label="Chiến hạm hoạt hình trên biển">
      {LAYERS.map((layer) => (
        <InsetArt key={layer.key} src={art[layer.key]} outer={layer.outer} inner={layer.inner} />
      ))}
    </div>
  );
}
