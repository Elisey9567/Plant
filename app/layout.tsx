import "./globals.css";
import Provider from "./provider";
export const metadata = { title: "Plant" };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <body>
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
