'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadPng, downloadSvg, figureSlug } from '@/lib/figure-export';

/**
 * A chart card that can hand you the figure.
 *
 * The export buttons live in the card header and are never inside the captured
 * region, so the exported figure carries no UI chrome — it is the chart as it
 * should appear in a document.
 */
export function FigureCard({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const t = useTranslations('figure');
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  function currentSvg(): SVGSVGElement | null {
    return containerRef.current?.querySelector('svg') ?? null;
  }

  /**
   * Paper white behind the figure. The charts are transparent, which reads as
   * nothing on a printed page and as a black rectangle in some viewers.
   */
  function background(): string {
    if (typeof window === 'undefined') return '#ffffff';
    return (
      window
        .getComputedStyle(document.documentElement)
        .getPropertyValue('--surface')
        .trim() || '#ffffff'
    );
  }

  async function exportAs(kind: 'svg' | 'png') {
    const svg = currentSvg();
    if (!svg) {
      setError(t('notReady'));
      return;
    }

    setError(null);
    const options = { background: background(), padding: 16 };

    try {
      if (kind === 'svg') {
        downloadSvg(svg, figureSlug(title), options);
      } else {
        await downloadPng(svg, figureSlug(title), 2, options);
      }
    } catch {
      setError(t('failed'));
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t('export')}>
                  <Download aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t('export')}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => void exportAs('png')}>
                  {t('png')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exportAs('svg')}>
                  {t('svg')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div ref={containerRef}>{children}</div>
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      </CardContent>
    </Card>
  );
}
