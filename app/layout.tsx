// Workaround: some editors/linters still flag CSS imports even when there's a declaration file.
// The declarations live in `global.d.ts` at the project root. If your editor still shows
// an error, reload the TypeScript server or the window.
import './globals.css'

export const metadata = {
  title: 'ToDo App',
  description: 'Minimal todo app',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
