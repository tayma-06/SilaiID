import './globals.css';
import './atelier.css';
import './workspace.css';
export const metadata = {title:'silaiD — From inspiration to your perfect fit',description:'Your personal design and tailoring studio.'};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><head><link rel="stylesheet" href="/fonts/fonts.css"/></head><body>{children}</body></html>}
