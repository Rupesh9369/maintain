import "@fontsource-variable/inter";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata = { title: "Project Manager" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><TooltipProvider>{children}</TooltipProvider></body>
    </html>
  );
}
