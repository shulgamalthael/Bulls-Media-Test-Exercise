'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SECTIONS } from '@/lib/sections';

export function Navigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" data-tour="menu" className="overflow-x-auto">
      <ul className="flex gap-1 p-2 lg:flex-col lg:p-3">
        {SECTIONS.map(({ href, title }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                data-tour={`nav-${href}`}
                aria-current={active ? 'page' : undefined}
                className={`block rounded px-3 py-2 text-sm whitespace-nowrap ${
                  active
                    ? 'bg-accent-soft font-semibold text-accent'
                    : 'text-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                {title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
