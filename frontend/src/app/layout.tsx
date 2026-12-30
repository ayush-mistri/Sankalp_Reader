import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible,
  DM_Sans,
  Inter,
  JetBrains_Mono,
  Lora,
  Merriweather,
  Newsreader,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
} from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

const merriweather = Merriweather({
  variable: "--font-merriweather",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sankalp Reader",
  description:
    "Upload your own PDF, EPUB, and TXT books, browse a 3D solid-wood oak bookcase, and pick up cleanly with your Silk Ribbon across desktop and mobile.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/images/sankalp-icon.png?v=5", type: "image/png" },
    ],
    shortcut: "/images/sankalp-icon.png?v=5",
    apple: "/images/sankalp-icon.png?v=5",
  },
};

export const viewport: Viewport = {
  themeColor: "#17221c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem('sankalp-ui-mode');if(m==='light'||m==='dark'){document.documentElement.setAttribute('data-ui-mode',m);var mc=document.querySelector('meta[name="theme-color"]');if(mc){mc.setAttribute('content',m==='light'?'#fffdf9':'#17221c');}}var t=localStorage.getItem('sankalp-ui-typography-v1');if(t){var p=JSON.parse(t);if(p&&p.font&&p.font!=='classic'){document.documentElement.setAttribute('data-ui-font',p.font);}}if(window.location.pathname==='/'&&localStorage.getItem('sankalp-has-session')==='1'&&sessionStorage.getItem('sr_initial_redirect_done')!=='1'){document.documentElement.setAttribute('data-pending-auth-redirect','1');}}catch(e){}})();`;
const SW_REGISTER_SCRIPT = `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable} ${atkinson.variable} ${jakarta.variable} ${dmSans.variable} ${outfit.variable} ${poppins.variable} ${lora.variable} ${merriweather.variable} ${playfair.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--text)]">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SW_REGISTER_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
