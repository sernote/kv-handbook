import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle({ label }: { label: string }) {
  function toggle() {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('handbook-theme', dark ? 'dark' : 'light');
    } catch {
      // Browsing with storage disabled still supports switching for this page.
    }
  }

  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className="header-icon">
      <Sun className="hidden dark:block" size={19} />
      <Moon className="dark:hidden" size={18} />
    </button>
  );
}
