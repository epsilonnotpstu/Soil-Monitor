'use client';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

/**
 * The constants, ready to paste into the sketch.
 *
 * The whole point of the workshop: the student should never retype a
 * coefficient. A transcription slip in a float is silent and would put a wrong
 * calibration in the field without any error to notice.
 */
export function FirmwareBlock({ code }: { code: string }) {
  const t = useTranslations('calibration');
  const tCommon = useTranslations('common');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Clipboard access can be refused; the code stays selectable by hand.
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-text-muted">{t('firmwareNote')}</p>
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? tCommon('copied') : tCommon('copy')}
        </Button>
      </div>

      {/* Wide code scrolls inside its own box, never the page. */}
      <pre className="numeric overflow-x-auto rounded-[var(--radius-control)] border border-border bg-surface-sunk p-3 text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
