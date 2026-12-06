import './globals.css';
export const metadata = { title: 'Printatrack — print your own race track', description: 'Printable 1:64 toy-car race tracks and wall art from real circuits.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
