import './globals.css';
import './atelier.css';
import './workspace.css';
import './playful.css';
import './measurements.css';
export const metadata = {
  title: 'silaiD — Your playful fitting studio',
  description: 'Design garments, build a stylized 3D avatar, compare colors and prepare a clear tailoring brief.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet"/><link rel="stylesheet" href="/fonts/fonts.css" /></head><body>{children}</body></html>;
}
