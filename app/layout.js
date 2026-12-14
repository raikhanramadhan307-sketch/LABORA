import './globals.css';

export const metadata = { title: 'Labora — Laboratory Inventory & Maintenance Management System', description: 'Sistem inventaris dan pemeliharaan aset laboratorium (LIMMS)' };

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
